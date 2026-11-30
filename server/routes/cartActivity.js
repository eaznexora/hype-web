const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const CartActivity = require('../models/CartActivity');
const User = require('../models/User');

// Middleware to extract optional customer auth token with suspension enforcement
async function optionalAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const secret = process.env.JWT_SECRET || 'hype_jwt_secret_key_2026_super_secure';
      const decoded = jwt.verify(token, secret);
      if (decoded && decoded.id) {
        const user = await User.findById(decoded.id).select('-password');
        if (user && user.isBlocked) {
          return res.status(403).json({
            success: false,
            code: 'ACCOUNT_BLOCKED',
            blocked: true,
            message: 'Your account has been suspended by HYPE Support.',
            error: 'Your account has been suspended by HYPE Support.',
          });
        }
        req.user = user;
      }
    }
  } catch (_) {}
  next();
}

/**
 * POST /api/cart-activity/sync
 * Public telemetry endpoint to upsert cart and checkout abandonment signals
 */
router.post('/sync', optionalAuth, async (req, res, next) => {
  try {
    const {
      sessionId,
      stage = 'cart',
      customer = {},
      shippingAddress = {},
      items = [],
      cartTotal = 0,
    } = req.body;

    if (!sessionId || typeof sessionId !== 'string' || !sessionId.trim()) {
      return res.status(400).json({
        success: false,
        error: 'sessionId is required for cart activity sync.',
      });
    }

    const cleanSessionId = sessionId.trim();

    // If items is empty array, remove active cart session cleanly
    if (!Array.isArray(items) || items.length === 0) {
      await CartActivity.deleteMany({ sessionId: cleanSessionId, status: 'active' });
      return res.json({
        success: true,
        message: 'Cart cleared. Session removed from active tracking.',
      });
    }

    // Prepare customer contact details
    let name = customer?.name ? String(customer.name).trim() : '';
    let email = customer?.email ? String(customer.email).toLowerCase().trim() : '';
    let phone = customer?.phone ? String(customer.phone).trim() : '';

    // Check if customer email or phone belongs to a blocked account
    if (email || phone) {
      const blockQuery = [];
      if (email) blockQuery.push({ email });
      if (phone) {
        const cleanPhone = String(phone).replace(/[\s\-\+]/g, '');
        const tenDigit = cleanPhone.length === 12 && cleanPhone.startsWith('91')
          ? cleanPhone.slice(2)
          : (cleanPhone.length === 11 && cleanPhone.startsWith('0') ? cleanPhone.slice(1) : cleanPhone);
        blockQuery.push({ phone: tenDigit });
      }
      const blockedCustomer = await User.findOne({ $or: blockQuery, isBlocked: true });
      if (blockedCustomer) {
        return res.status(403).json({
          success: false,
          code: 'ACCOUNT_BLOCKED',
          blocked: true,
          message: 'Your account has been suspended by HYPE Support.',
          error: 'Your account has been suspended by HYPE Support.',
        });
      }
    }

    // If logged-in user, auto-enrich
    let userId = null;
    if (req.user && req.user._id) {
      userId = req.user._id;
      if (!name && req.user.name) name = req.user.name;
      if (!email && req.user.email) email = req.user.email;
      if (!phone && req.user.phone) phone = req.user.phone;
    }

    // Format items
    const formattedItems = items.map((it) => ({
      productId: it.productId ? String(it.productId) : '',
      title: it.title || it.name || 'HYPE Item',
      image: it.image || '',
      price: Math.max(0, Number(it.price) || 0),
      mrp: Math.max(0, Number(it.mrp) || Number(it.price) || 0),
      size: it.size ? String(it.size).trim() : 'M',
      color: it.color ? String(it.color).trim() : 'Standard',
      quantity: Math.max(1, parseInt(it.quantity, 10) || 1),
    }));

    // Calculate total if not provided
    const calculatedTotal = cartTotal > 0
      ? Number(cartTotal)
      : formattedItems.reduce((acc, it) => acc + it.price * it.quantity, 0);

    const validStage = ['cart', 'checkout'].includes(stage) ? stage : 'cart';

    // Find existing session
    const existing = await CartActivity.findOne({ sessionId: cleanSessionId });

    if (existing && existing.status === 'converted') {
      // If already converted into an order, do not re-open as active
      return res.json({
        success: true,
        message: 'Session already converted to an order.',
        data: existing,
      });
    }

    const updateDoc = {
      stage: validStage,
      status: 'active',
      items: formattedItems,
      cartTotal: calculatedTotal,
      lastActivityAt: new Date(),
    };

    if (userId) updateDoc.userId = userId;

    // Only overwrite non-empty customer info
    if (name || email || phone || existing?.customer) {
      updateDoc.customer = {
        name: name || existing?.customer?.name || '',
        email: email || existing?.customer?.email || '',
        phone: phone || existing?.customer?.phone || '',
      };
    }

    if (shippingAddress && typeof shippingAddress === 'object') {
      updateDoc.shippingAddress = {
        line1: shippingAddress.line1 ? String(shippingAddress.line1).trim() : (existing?.shippingAddress?.line1 || ''),
        line2: shippingAddress.line2 ? String(shippingAddress.line2).trim() : (existing?.shippingAddress?.line2 || ''),
        city: shippingAddress.city ? String(shippingAddress.city).trim() : (existing?.shippingAddress?.city || ''),
        state: shippingAddress.state ? String(shippingAddress.state).trim() : (existing?.shippingAddress?.state || ''),
        pincode: shippingAddress.pincode ? String(shippingAddress.pincode).trim() : (existing?.shippingAddress?.pincode || ''),
      };
    }

    const doc = await CartActivity.findOneAndUpdate(
      { sessionId: cleanSessionId },
      { $set: updateDoc },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    res.json({
      success: true,
      data: doc,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
