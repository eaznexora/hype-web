const express = require('express');
const mongoose = require('mongoose');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const Razorpay = require('razorpay');
const Order = require('../models/Order');
const User = require('../models/User');
const Product = require('../models/Product');
const CartActivity = require('../models/CartActivity');
const SiteSettings = require('../models/SiteSettings');
const { protectAuth, optionalAuth } = require('../middleware/auth');
const { resolveSizePricing } = require('../utils/productPricing');

const router = express.Router();

/**
 * Helper: Normalize & validate Indian 10-digit phone
 */
function normalizeIndianPhone(phone) {
  if (!phone) return null;
  const clean = String(phone).replace(/[\s\-\+]/g, '');
  let tenDigit = clean;
  if (clean.length === 12 && clean.startsWith('91')) {
    tenDigit = clean.slice(2);
  } else if (clean.length === 11 && clean.startsWith('0')) {
    tenDigit = clean.slice(1);
  }
  if (/^[6-9]\d{9}$/.test(tenDigit)) {
    return tenDigit;
  }
  return null;
}

/**
 * Helper: Atomically generate sequential invoice number
 */
async function generateInvoiceNumber() {
  const lastOrderWithInvoice = await Order.findOne({
    invoiceNumber: { $exists: true, $ne: null, $nin: ['', null] },
  })
    .sort({ createdAt: -1 })
    .select('invoiceNumber');

  let nextSeq = 1001;
  if (lastOrderWithInvoice && lastOrderWithInvoice.invoiceNumber) {
    const match = String(lastOrderWithInvoice.invoiceNumber).match(/(\d+)$/);
    if (match) {
      nextSeq = parseInt(match[1], 10) + 1;
    }
  }
  return `HYPE-INV-${nextSeq}`;
}

/**
 * POST /api/orders/razorpay/create
 * Calculates order total server-side from MongoDB product prices,
 * creates a Razorpay order, and saves a pending Order in MongoDB.
 */
router.post('/razorpay/create', optionalAuth, async (req, res) => {
  try {
    const { items, customer, shippingAddress, billingAddress, paymentMethod } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'Order items are required.' });
    }

    let subtotal = 0;
    const resolvedItems = [];

    for (const item of items) {
      const productId = item.productId || item._id || item.id;
      const qty = Math.max(1, parseInt(item.quantity || 1, 10));
      let title = item.name || item.title || 'HYPE Product';
      let image = item.image || '';

      let prod = null;
      if (productId && mongoose.Types.ObjectId.isValid(productId)) {
        prod = await Product.findById(productId);
      }
      if (!prod && item.slug) {
        prod = await Product.findOne({ slug: String(item.slug).toLowerCase().trim() });
      }
      if (!prod) {
        return res.status(400).json({
          success: false,
          error: `Product "${title}" could not be verified. Please refresh your cart.`,
        });
      }

      const resolvedPricing = resolveSizePricing(prod, item.size || '');
      const unitPrice = Number(resolvedPricing.price);
      title = prod.name || title;
      image = (Array.isArray(prod.images) && prod.images[0]) || prod.image || image;

      subtotal += unitPrice * qty;
      resolvedItems.push({
        productId: prod._id,
        name: title,
        price: unitPrice,
        quantity: qty,
        size: resolvedPricing.matchedSize || item.size || 'M',
        color: item.color || '',
        image,
      });
    }

    const total = subtotal;
    const amount = Math.round(total * 100); // paise
    if (amount <= 0) {
      return res.status(400).json({ success: false, error: 'Invalid order total.' });
    }

    const razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });

    const receipt = `hype_${Date.now()}`;
    const rzpOrder = await razorpay.orders.create({
      amount,
      currency: 'INR',
      receipt,
    });

    const order = await Order.create({
      userId: req.user ? req.user._id : undefined,
      customer: customer || {},
      shippingAddress: shippingAddress || {},
      billingAddress: billingAddress || shippingAddress || {},
      items: resolvedItems,
      subtotal,
      total,
      totalAmount: total,
      paymentMethod: paymentMethod || 'Razorpay',
      paymentStatus: 'pending',
      status: 'pending',
      razorpayOrderId: rzpOrder.id,
      invoiceNumber: undefined,
    });

    return res.json({
      success: true,
      keyId: process.env.RAZORPAY_KEY_ID,
      razorpayOrderId: rzpOrder.id,
      amount,
      currency: 'INR',
      orderId: order._id,
    });
  } catch (err) {
    console.error('[RAZORPAY CREATE ERROR]:', err);
    const errorMsg =
      err.error?.description ||
      err.message ||
      'Failed to initialize Razorpay payment';
    return res.status(500).json({
      success: false,
      error: errorMsg,
      message: errorMsg,
    });
  }
});

/**
 * POST /api/orders/razorpay/verify
 * Verifies Razorpay HMAC signature, marks Order as paid & confirmed, and decrements product stock.
 */
router.post('/razorpay/verify', async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, error: 'Missing Razorpay verification fields.' });
    }

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ success: false, error: 'Invalid payment signature.' });
    }

    const order = orderId
      ? await Order.findById(orderId)
      : await Order.findOne({ razorpayOrderId: razorpay_order_id });

    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found.' });
    }

    order.paymentStatus = 'paid';
    order.status = 'confirmed';
    order.razorpayPaymentId = razorpay_payment_id;
    order.razorpaySignature = razorpay_signature;
    if (!order.invoiceNumber) {
      order.invoiceNumber = await generateInvoiceNumber();
    }
    await order.save();

    // Decrement product stock
    for (const item of order.items || []) {
      if (item.productId && mongoose.Types.ObjectId.isValid(item.productId)) {
        await Product.findByIdAndUpdate(item.productId, {
          $inc: { stock: -Math.abs(item.quantity || 1) },
        });
      }
    }

    return res.json({
      success: true,
      orderId: order._id,
      orderNumber: order.orderNumber,
      order,
    });
  } catch (err) {
    console.error('[RAZORPAY VERIFY ERROR]:', err);
    return res.status(500).json({ success: false, error: err.message || 'Payment verification failed.' });
  }
});

/**
 * POST /api/orders/verify-payment
 * Universal alias for Razorpay payment verification
 */
router.post('/verify-payment', async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, error: 'Missing payment verification fields.' });
    }

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ success: false, error: 'Invalid payment signature.' });
    }

    const order = orderId
      ? await Order.findById(orderId)
      : await Order.findOne({ razorpayOrderId: razorpay_order_id });

    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found.' });
    }

    order.paymentStatus = 'paid';
    order.status = 'confirmed';
    order.razorpayPaymentId = razorpay_payment_id;
    order.razorpaySignature = razorpay_signature;
    if (!order.invoiceNumber) {
      order.invoiceNumber = await generateInvoiceNumber();
    }
    await order.save();

    for (const item of order.items || []) {
      if (item.productId && mongoose.Types.ObjectId.isValid(item.productId)) {
        await Product.findByIdAndUpdate(item.productId, {
          $inc: { stock: -Math.abs(item.quantity || 1) },
        });
      }
    }

    return res.json({
      success: true,
      orderId: order._id,
      orderNumber: order.orderNumber,
      order,
    });
  } catch (err) {
    console.error('[VERIFY PAYMENT ERROR]:', err);
    return res.status(500).json({ success: false, error: err.message || 'Payment verification failed.' });
  }
});

/**
 * POST /api/orders
 * Create a new order (Works seamlessly for logged-in users and guests)
 * If guest, creates customer account & returns customer JWT token
 */
router.post('/', optionalAuth, async (req, res) => {
  try {
    const { customer, shippingAddress, billingAddress, items, paymentMethod = 'COD', notes } = req.body;

    // 1. Validation: Items
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Order must contain at least one item.',
      });
    }

    // 2. Validation: Customer info
    if (!customer || !customer.name || !customer.email || !customer.phone) {
      return res.status(400).json({
        success: false,
        error: 'Customer name, email, and phone number are required.',
      });
    }

    const cleanEmail = customer.email.toLowerCase().trim();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a valid email address.',
      });
    }

    // Check if account is suspended/blocked
    const existingCustomer = req.user || (cleanEmail ? await User.findOne({ email: cleanEmail }) : null);
    if (existingCustomer && existingCustomer.isBlocked) {
      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_BLOCKED',
        blocked: true,
        message: 'Your account has been suspended by HYPE Support.',
        error: 'Your account has been suspended by HYPE Support.',
      });
    }

    const cleanPhone = normalizeIndianPhone(customer.phone);
    if (!existingCustomer && cleanPhone) {
      const phoneUser = await User.findOne({ phone: cleanPhone });
      if (phoneUser && phoneUser.isBlocked) {
        return res.status(403).json({
          success: false,
          code: 'ACCOUNT_BLOCKED',
          blocked: true,
          message: 'Your account has been suspended by HYPE Support.',
          error: 'Your account has been suspended by HYPE Support.',
        });
      }
    }
    if (!cleanPhone) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a valid 10-digit Indian mobile number (e.g., 9876543210).',
      });
    }

    // 3. Validation: Shipping address
    if (
      !shippingAddress ||
      !shippingAddress.line1 ||
      !shippingAddress.city ||
      !shippingAddress.state ||
      !shippingAddress.pincode
    ) {
      return res.status(400).json({
        success: false,
        error: 'Delivery address line, city, state, and 6-digit PIN code are required.',
      });
    }

    const cleanPincode = String(shippingAddress.pincode).trim();
    if (!/^[1-9][0-9]{5}$/.test(cleanPincode)) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a valid 6-digit Indian PIN code.',
      });
    }

    // 4. Resolve or create customer User and auto-sync Profile & Addresses
    let user = req.user;
    if (!user) {
      user = await User.findOne({ email: cleanEmail });
      if (!user) {
        const randomPass = Math.random().toString(36).slice(-8) + Math.random().toString(36).slice(-8);
        user = new User({
          name: customer.name.trim(),
          email: cleanEmail,
          phone: cleanPhone,
          passwordHash: randomPass,
          role: 'customer',
          addresses: [],
        });
      }
    }

    let userChanged = false;

    // Update missing name or phone
    if ((!user.name || user.name === 'Customer' || user.name === 'HYPE Member') && customer.name && customer.name.trim()) {
      user.name = customer.name.trim();
      userChanged = true;
    }
    if (!user.phone && cleanPhone) {
      user.phone = cleanPhone;
      userChanged = true;
    }

    if (!Array.isArray(user.addresses)) {
      user.addresses = [];
    }

    const normLine1 = shippingAddress.line1.trim().toLowerCase();
    const normCity = shippingAddress.city.trim().toLowerCase();
    const normState = shippingAddress.state.trim().toLowerCase();
    const normPin = cleanPincode.toLowerCase();

    const addressExists = user.addresses.some((a) => {
      return (
        (a.line1 || '').trim().toLowerCase() === normLine1 &&
        (a.city || '').trim().toLowerCase() === normCity &&
        (a.state || '').trim().toLowerCase() === normState &&
        (a.pincode || '').trim().toLowerCase() === normPin
      );
    });

    if (!addressExists) {
      user.addresses.push({
        label: user.addresses.length === 0 ? 'Home' : 'Delivery Address',
        line1: shippingAddress.line1.trim(),
        line2: shippingAddress.line2 ? shippingAddress.line2.trim() : '',
        city: shippingAddress.city.trim(),
        state: shippingAddress.state.trim(),
        pincode: cleanPincode,
        country: shippingAddress.country ? shippingAddress.country.trim() : 'India',
        isDefault: user.addresses.length === 0,
      });
      userChanged = true;
    }

    if (userChanged) {
      await user.save();
    }

    // 5. Generate Customer JWT
    const secret = process.env.JWT_SECRET || 'hype_secret_fallback_key';
    const customerToken = jwt.sign(
      {
        id: user._id,
        role: user.role,
        email: user.email,
      },
      secret,
      { expiresIn: '30d' }
    );

    // 6. Authoritative Server-Side Pricing (resolve per-size price directly from MongoDB Product)
    let subtotal = 0;
    const validatedItems = [];
    for (const it of items) {
      const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
      const pid = it.productId || it._id || it.id;
      let prod = null;
      if (pid && mongoose.Types.ObjectId.isValid(pid)) {
        prod = await Product.findById(pid);
      }
      if (!prod && it.slug) {
        prod = await Product.findOne({ slug: String(it.slug).toLowerCase().trim() });
      }
      if (!prod) {
        return res.status(400).json({
          success: false,
          error: `Product "${it.name || it.title || 'Item'}" could not be verified. Please refresh your cart.`,
        });
      }
      const resolvedPricing = resolveSizePricing(prod, it.size || '');
      const price = Math.max(0, Number(resolvedPricing.price) || 0);
      subtotal += price * qty;
      validatedItems.push({
        productId: prod._id,
        name: prod.name || it.name || it.title || 'HYPE Item',
        price,
        quantity: qty,
        size: resolvedPricing.matchedSize || it.size || '',
        color: it.color || '',
        image: (Array.isArray(prod.images) && prod.images[0]) || prod.image || it.image || '',
      });
    }

    const deliveryFee = subtotal >= 1000 ? 0 : 99;
    const discount = Math.max(0, Number(req.body.discount) || 0);
    const totalAmount = Math.max(0, subtotal + deliveryFee - discount);

    // 7. Generate Unique Order Number
    const orderNumber = `HYP-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    const methodUpper = String(paymentMethod || 'UPI').toUpperCase();
    const normalizedPaymentMethod = ['UPI', 'CARD', 'COD', 'NETBANKING'].includes(methodUpper)
      ? methodUpper
      : 'UPI';

    const order = new Order({
      orderNumber,
      userId: user._id,
      customer: {
        name: customer.name.trim(),
        email: cleanEmail,
        phone: cleanPhone,
      },
      shippingAddress: {
        line1: shippingAddress.line1.trim(),
        line2: shippingAddress.line2 ? shippingAddress.line2.trim() : '',
        city: shippingAddress.city.trim(),
        state: shippingAddress.state.trim(),
        pincode: cleanPincode,
        country: shippingAddress.country ? shippingAddress.country.trim() : 'India',
      },
      billingAddress: billingAddress || shippingAddress || {},
      items: validatedItems,
      subtotal,
      discount,
      deliveryFee,
      totalAmount,
      paymentMethod: normalizedPaymentMethod,
      paymentStatus: normalizedPaymentMethod === 'COD' ? 'pending' : 'paid',
      orderStatus: 'pending',
    });

    if (normalizedPaymentMethod === 'COD' || order.paymentStatus === 'paid') {
      order.invoiceNumber = await generateInvoiceNumber();
    }

    await order.save();

    // Mark matching CartActivity as converted so completed orders never show as abandoned
    try {
      const sessionId = req.body.sessionId;
      const conditions = [];
      if (sessionId && typeof sessionId === 'string' && sessionId.trim()) {
        conditions.push({ sessionId: sessionId.trim() });
      }
      if (user && user._id) {
        conditions.push({ userId: user._id });
      }
      if (cleanEmail) {
        conditions.push({ 'customer.email': cleanEmail });
      }
      if (cleanPhone) {
        conditions.push({ 'customer.phone': cleanPhone });
      }

      if (conditions.length > 0) {
        await CartActivity.updateMany(
          { $or: conditions, status: 'active' },
          { $set: { status: 'converted', stage: 'checkout', lastActivityAt: new Date() } }
        );
      }
    } catch (cartActErr) {
      console.warn('[CART ACTIVITY CONVERSION ERROR]:', cartActErr.message);
    }

    return res.status(201).json({
      success: true,
      message: 'Order placed successfully.',
      orderNumber: order.orderNumber,
      order,
      token: customerToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        addresses: user.addresses,
      },
    });
  } catch (error) {
    console.error('[CREATE ORDER ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to place order. Please try again.',
    });
  }
});

/**
 * GET /api/orders/my & /api/orders/my-orders
 * Return all orders for the authenticated customer
 */
const handleGetMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({
      $or: [{ userId: req.user._id }, { 'customer.email': req.user.email }],
    }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (error) {
    console.error('[GET MY ORDERS ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve your order history.',
    });
  }
};

router.get('/my-orders', protectAuth, handleGetMyOrders);
router.get('/my', protectAuth, handleGetMyOrders);

/**
 * GET /api/orders/:id/invoice
 * Retrieve invoice data (order + SiteSettings invoiceConfig) for customer or admin
 */
router.get('/:id/invoice', async (req, res) => {
  try {
    const { id } = req.params;
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    } else if (req.query.token) {
      token = req.query.token;
    }

    let decoded = null;
    if (token) {
      try {
        decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret_key');
      } catch (err) {
        // Token invalid or expired
      }
    }

    let query = {};
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      query = { _id: id };
    } else {
      query = { orderNumber: id.toUpperCase() };
    }

    const order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({
        success: false,
        error: 'Order not found.',
      });
    }

    // Access control:
    // If decoded user is admin or subadmin with orders permission
    const isAdmin = decoded && (decoded.role === 'admin' || decoded.role === 'sub-admin' || (decoded.permissions && decoded.permissions.includes('orders')));
    
    // Or if decoded user is customer matching order.userId or customer.email
    const isOwner = decoded && (
      (order.userId && order.userId.toString() === decoded.id) ||
      (order.userId && order.userId.toString() === decoded._id) ||
      (order.customer && order.customer.email && decoded.email && order.customer.email.toLowerCase() === decoded.email.toLowerCase())
    );

    // If order was placed as guest, allow access if request provides matching guest verification query or token
    const guestSecret = req.query.phone || req.query.email;
    const isGuestMatch = guestSecret && (
      (order.customer && order.customer.phone && order.customer.phone === guestSecret) ||
      (order.customer && order.customer.email && order.customer.email.toLowerCase() === guestSecret.toLowerCase())
    );

    if (!isAdmin && !isOwner && !isGuestMatch && !decoded) {
      // If no valid auth provided at all
      return res.status(401).json({
        success: false,
        error: 'Authentication or order ownership required to view invoice.',
      });
    }

    if (!isAdmin && !isOwner && !isGuestMatch) {
      return res.status(403).json({
        success: false,
        error: 'You are not authorized to view this invoice.',
      });
    }

    // Assign invoiceNumber if not already assigned and order is paid/confirmed
    if (!order.invoiceNumber && (order.paymentStatus === 'paid' || order.orderStatus !== 'cancelled')) {
      order.invoiceNumber = (await generateInvoiceNumber()) || ('HYPE-INV-' + (order.orderNumber ? order.orderNumber.replace(/[^0-9]/g, '') : Date.now()));
      await order.save();
    }

    let settings = {};
    try {
      if (typeof SiteSettings.getSingleton === 'function') {
        settings = await SiteSettings.getSingleton();
      } else {
        settings = (await SiteSettings.findOne()) || {};
      }
    } catch (_) {
      settings = (await SiteSettings.findOne()) || {};
    }

    // Clean fallback for older orders without billingAddress or invoiceNumber
    const orderObj = order.toObject ? order.toObject() : order;
    if (!orderObj.invoiceNumber) {
      orderObj.invoiceNumber = 'HYPE-INV-' + (orderObj.orderNumber ? orderObj.orderNumber.replace(/[^0-9]/g, '') : Date.now());
    }
    if (!orderObj.billingAddress && orderObj.shippingAddress) {
      orderObj.billingAddress = {
        fullName: orderObj.customer?.name || orderObj.shippingAddress?.fullName || '',
        companyName: '',
        gstin: '',
        addressLine1: orderObj.shippingAddress.line1 || orderObj.shippingAddress.addressLine1 || '',
        addressLine2: orderObj.shippingAddress.line2 || orderObj.shippingAddress.addressLine2 || '',
        city: orderObj.shippingAddress.city || '',
        state: orderObj.shippingAddress.state || '',
        pincode: orderObj.shippingAddress.pincode || '',
        country: orderObj.shippingAddress.country || 'India',
        phone: orderObj.customer?.phone || orderObj.shippingAddress?.phone || '',
      };
    }

    return res.status(200).json({
      success: true,
      order: orderObj,
      invoiceConfig: (settings && settings.invoiceConfig) || {},
    });
  } catch (error) {
    console.error('[GET INVOICE ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve invoice data.',
    });
  }
});

/**
 * GET /api/orders/:id
 * Retrieve a single order by ID or orderNumber
 */
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const { id } = req.params;
    let query = {};
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      query = { _id: id };
    } else {
      query = { orderNumber: id.toUpperCase() };
    }

    const order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({
        success: false,
        error: 'Order not found.',
      });
    }

    // If request has authenticated user, ensure they own it or are admin
    if (req.user && req.user.role !== 'admin') {
      const isOwner =
        (order.userId && order.userId.toString() === req.user._id.toString()) ||
        order.customer.email.toLowerCase() === req.user.email.toLowerCase();
      if (!isOwner) {
        return res.status(403).json({
          success: false,
          error: 'You are not authorized to view this order.',
        });
      }
    }

    return res.status(200).json({
      success: true,
      order,
    });
  } catch (error) {
    console.error('[GET ORDER ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve order details.',
    });
  }
});

module.exports = router;
