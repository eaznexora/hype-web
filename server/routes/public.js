const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const Subscriber = require('../models/Subscriber');
const Inquiry = require('../models/Inquiry');
const User = require('../models/User');
const Order = require('../models/Order');
const SiteSettings = require('../models/SiteSettings');
const { resolveHomepageLayout, extractPromoBadgeSettings } = require('../utils/homepageLayout');

/**
 * Helper to resolve full customer telemetry from JWT, email, or submitted payload
 */
async function getCustomerTelemetry(email, authHeader, submittedUserData) {
  let user = null;
  let userId = null;

  // 1. Try resolving user from JWT if token present
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const secret = process.env.JWT_SECRET || 'hype_ecommerce_secure_secret_key_2026';
      const decoded = jwt.verify(token, secret);
      if (decoded && (decoded.id || decoded.userId)) {
        user = await User.findById(decoded.id || decoded.userId).lean();
      }
    } catch (_) {}
  }

  // 2. If not found via token, lookup by email
  if (!user && email) {
    user = await User.findOne({ email: email.toLowerCase() }).lean();
  }

  // 3. Fallback to submittedUserData userId
  if (!user && submittedUserData && submittedUserData.userId) {
    try {
      user = await User.findById(submittedUserData.userId).lean();
    } catch (_) {}
  }

  const isRegisteredUser = Boolean(user || (submittedUserData && (submittedUserData.userId || submittedUserData.isRegisteredUser)));
  userId = user ? user._id : (submittedUserData && submittedUserData.userId ? submittedUserData.userId : null);

  // Determine name and phone
  const name = (user && user.name) || (submittedUserData && submittedUserData.name) || '';
  const phone = (user && user.phone) || (submittedUserData && submittedUserData.phone) || '';

  // Determine default or latest saved address
  let savedAddress = { line1: '', line2: '', city: '', state: '', pincode: '' };
  if (user && Array.isArray(user.addresses) && user.addresses.length > 0) {
    const defaultAddr = user.addresses.find(a => a.isDefault) || user.addresses[user.addresses.length - 1];
    if (defaultAddr) {
      savedAddress = {
        line1: defaultAddr.line1 || '',
        line2: defaultAddr.line2 || '',
        city: defaultAddr.city || '',
        state: defaultAddr.state || '',
        pincode: defaultAddr.pincode || '',
      };
    }
  } else if (submittedUserData && submittedUserData.address) {
    const a = submittedUserData.address;
    savedAddress = {
      line1: a.line1 || '',
      line2: a.line2 || '',
      city: a.city || '',
      state: a.state || '',
      pincode: a.pincode || '',
    };
  }

  // Calculate order metrics for this customer in hype-ecommerce
  const queryConditions = [];
  if (userId) queryConditions.push({ userId });
  if (email) queryConditions.push({ 'customer.email': email.toLowerCase() });

  let ordersCount = 0;
  let totalSpent = 0;

  if (queryConditions.length > 0) {
    try {
      const orders = await Order.find({ $or: queryConditions }).lean();
      ordersCount = orders.length;
      totalSpent = orders.reduce((sum, ord) => sum + (ord.total || ord.totalAmount || 0), 0);

      // Fallback address from latest order if not in profile
      if (!savedAddress.city && orders.length > 0) {
        const latestOrder = orders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
        if (latestOrder && latestOrder.shippingAddress) {
          const sa = latestOrder.shippingAddress;
          savedAddress = {
            line1: sa.line1 || '',
            line2: sa.line2 || '',
            city: sa.city || '',
            state: sa.state || '',
            pincode: sa.pincode || '',
          };
        }
      }
    } catch (_) {}
  }

  return {
    isRegisteredUser,
    userId,
    name,
    phone,
    savedAddress,
    ordersCount,
    totalSpent,
  };
}

/**
 * POST /api/newsletter/subscribe
 * Enriches subscriber and creates an entry in Inquiry stream
 */
router.post('/newsletter/subscribe', async (req, res) => {
  try {
    const { email, source = 'footer', userData = null } = req.body;

    if (!email || typeof email !== 'string') {
      return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
    }

    const cleanedEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanedEmail)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
    }

    // Resolve customer telemetry (registered status, orders, address, spend)
    const telemetry = await getCustomerTelemetry(cleanedEmail, req.headers.authorization, userData);

    // 1. Maintain unique Subscriber record
    let subscriber = await Subscriber.findOne({ email: cleanedEmail });
    let alreadySubscribed = false;

    if (subscriber) {
      alreadySubscribed = true;
      subscriber.isActive = true;
      if (telemetry.name) subscriber.name = telemetry.name;
      if (telemetry.phone) subscriber.phone = telemetry.phone;
      subscriber.isRegisteredUser = telemetry.isRegisteredUser;
      if (telemetry.userId) subscriber.userId = telemetry.userId;
      await subscriber.save();
    } else {
      subscriber = await Subscriber.create({
        email: cleanedEmail,
        name: telemetry.name,
        phone: telemetry.phone,
        isRegisteredUser: telemetry.isRegisteredUser,
        userId: telemetry.userId,
        source: source || 'Newsletter Signup',
        subscribedAt: new Date(),
      });
    }

    // 2. Sync to unified Inquiry stream so newsletter signups appear in admin/inquiries.html
    let inquiry = await Inquiry.findOne({ email: cleanedEmail, type: 'newsletter' });
    if (inquiry) {
      inquiry.name = telemetry.name || inquiry.name || 'Newsletter Subscriber';
      inquiry.phone = telemetry.phone || inquiry.phone;
      inquiry.isRegisteredUser = telemetry.isRegisteredUser;
      inquiry.userId = telemetry.userId || inquiry.userId;
      inquiry.savedAddress = telemetry.savedAddress;
      inquiry.ordersCount = telemetry.ordersCount;
      inquiry.totalSpent = telemetry.totalSpent;
      inquiry.status = 'unread'; // Flag as unread activity
      inquiry.source = 'Newsletter Signup';
      inquiry.updatedAt = new Date();
      await inquiry.save();
    } else {
      inquiry = await Inquiry.create({
        type: 'newsletter',
        name: telemetry.name || 'Newsletter Subscriber',
        email: cleanedEmail,
        phone: telemetry.phone || '',
        subject: 'Newsletter Signup',
        message: 'Subscribed via Footer Stay in the Loop',
        source: 'Newsletter Signup',
        status: 'unread',
        isRegisteredUser: telemetry.isRegisteredUser,
        userId: telemetry.userId,
        savedAddress: telemetry.savedAddress,
        ordersCount: telemetry.ordersCount,
        totalSpent: telemetry.totalSpent,
      });
    }

    return res.status(alreadySubscribed ? 200 : 201).json({
      success: true,
      alreadySubscribed,
      message: alreadySubscribed
        ? "You're already on the VIP drop list!"
        : "Welcome to HYPE! You're subscribed for early drop access.",
      subscriber: {
        id: subscriber._id,
        email: subscriber.email,
        isRegisteredUser: telemetry.isRegisteredUser,
        name: telemetry.name,
      },
      inquiryId: inquiry._id,
    });
  } catch (error) {
    console.error('[Newsletter] Subscription error:', error);
    if (error.code === 11000) {
      return res.status(200).json({
        success: true,
        alreadySubscribed: true,
        message: "You're already on the VIP drop list!",
      });
    }
    return res.status(500).json({ success: false, error: 'Failed to process subscription. Please try again.' });
  }
});

/**
 * POST /api/contact/inquiry & /api/inquiries
 * Enriches contact inquiry with full customer dossier
 */
const handleInquiry = async (req, res) => {
  try {
    const { name, email, phone = '', subject = 'General Inquiry', message, userData = null } = req.body;

    if (!name || !email || !message) {
      return res.status(400).json({
        success: false,
        error: 'Name, email, and message are required fields.',
      });
    }

    const cleanedEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanedEmail)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
    }

    // Resolve customer telemetry
    const telemetry = await getCustomerTelemetry(cleanedEmail, req.headers.authorization, userData);

    const inquiry = await Inquiry.create({
      type: 'contact',
      name: name.trim() || telemetry.name || 'Guest Customer',
      email: cleanedEmail,
      phone: (phone || telemetry.phone || '').trim(),
      subject: (subject || 'General Inquiry').trim(),
      message: message.trim(),
      source: 'Contact Inquiry',
      status: 'unread',
      isRegisteredUser: telemetry.isRegisteredUser,
      userId: telemetry.userId,
      savedAddress: telemetry.savedAddress,
      ordersCount: telemetry.ordersCount,
      totalSpent: telemetry.totalSpent,
    });

    return res.status(201).json({
      success: true,
      message: 'Thank you! Your message has been received. Our team will contact you shortly.',
      inquiryId: inquiry._id,
      telemetry: {
        isRegisteredUser: telemetry.isRegisteredUser,
        ordersCount: telemetry.ordersCount,
        totalSpent: telemetry.totalSpent,
      },
    });
  } catch (error) {
    console.error('[Inquiry] Submission error:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to submit inquiry. Please try again.',
    });
  }
};

router.post('/contact/inquiry', handleInquiry);
router.post('/inquiries', handleInquiry);

/**
 * GET /api/public/settings
 * Returns public site settings (social links & homepage SEO)
 */
router.get('/public/settings', async (req, res) => {
  try {
    const settings = await SiteSettings.getSingleton();
    let layoutInfo = { isCustomized: false, layout: [] };
    try {
      layoutInfo = await resolveHomepageLayout(settings.homepageLayout || []);
    } catch (layoutErr) {
      console.warn('[Public Settings] Homepage layout resolve warn:', layoutErr.message);
    }
    return res.json({
      success: true,
      socialLinks: settings.socialLinks || { instagram: '', facebook: '', tiktok: '', youtube: '' },
      homepageSeo: settings.homepageSeo || { title: '', metaDescription: '' },
      invoiceConfig: settings.invoiceConfig || {},
      hasCustomHomepageLayout: layoutInfo.isCustomized,
      homepageLayout: layoutInfo.layout,
      ...extractPromoBadgeSettings(settings),
    });
  } catch (error) {
    console.error('[Public Settings] Fetch error:', error);
    return res.status(500).json({ success: false, error: 'Failed to load site settings.' });
  }
});

module.exports = router;
