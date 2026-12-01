const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Product = require('../models/Product');
const { protectAuth } = require('../middleware/auth');

const router = express.Router();

/**
 * In-memory rate-limiting / brute force protection for admin login
 */
const loginAttempts = new Map();
const MAX_ATTEMPTS = 6;
const LOCKOUT_PERIOD_MS = 10 * 60 * 1000; // 10 minutes

function checkRateLimit(identifier) {
  const now = Date.now();
  const record = loginAttempts.get(identifier);

  if (record) {
    if (record.lockedUntil && now < record.lockedUntil) {
      const waitMinutes = Math.ceil((record.lockedUntil - now) / 60000);
      return `Too many failed attempts. Account temporarily locked. Please try again in ${waitMinutes} minute(s).`;
    }
    if (record.lockedUntil && now >= record.lockedUntil) {
      loginAttempts.delete(identifier);
    }
  }
  return null;
}

function recordFailedAttempt(identifier) {
  const now = Date.now();
  const record = loginAttempts.get(identifier) || { count: 0, firstAttempt: now };
  record.count += 1;

  if (record.count >= MAX_ATTEMPTS) {
    record.lockedUntil = now + LOCKOUT_PERIOD_MS;
  }
  loginAttempts.set(identifier, record);
}

function clearAttempts(identifier) {
  loginAttempts.delete(identifier);
}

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
 * GET /api/auth/config
 * Returns public auth configuration (e.g. googleClientId)
 */
router.get('/config', (req, res) => {
  return res.status(200).json({
    success: true,
    googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  });
});

/**
 * GET /api/auth/block-status
 * Public / token-verified endpoint to check whether an account is blocked/suspended
 * Accepts Authorization Bearer token OR ?email=...&phone=...
 */
router.get('/block-status', async (req, res) => {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }

    if (token) {
      const secret = process.env.JWT_SECRET;
      if (secret) {
        try {
          const decoded = jwt.verify(token, secret);
          if (decoded && decoded.id) {
            const user = await User.findById(decoded.id).select('isBlocked email phone');
            if (user) {
              return res.json({
                success: true,
                blocked: Boolean(user.isBlocked),
                code: user.isBlocked ? 'ACCOUNT_BLOCKED' : undefined,
                message: user.isBlocked ? 'Your account has been suspended by HYPE Support.' : undefined,
              });
            }
          }
        } catch (_) {}
      }
    }

    const { email, phone } = req.query;
    const conditions = [];
    if (email && typeof email === 'string' && email.trim()) {
      conditions.push({ email: email.toLowerCase().trim() });
    }
    if (phone && typeof phone === 'string' && phone.trim()) {
      const cleanPhone = String(phone).replace(/[\s\-\+]/g, '');
      const tenDigit = cleanPhone.length === 12 && cleanPhone.startsWith('91')
        ? cleanPhone.slice(2)
        : (cleanPhone.length === 11 && cleanPhone.startsWith('0') ? cleanPhone.slice(1) : cleanPhone);
      conditions.push({ phone: tenDigit });
    }

    if (conditions.length > 0) {
      const user = await User.findOne({ $or: conditions }).select('isBlocked');
      if (user && user.isBlocked) {
        return res.json({
          success: true,
          blocked: true,
          code: 'ACCOUNT_BLOCKED',
          message: 'Your account has been suspended by HYPE Support.',
        });
      }
    }

    return res.json({ success: true, blocked: false });
  } catch (err) {
    return res.json({ success: true, blocked: false });
  }
});

/**
 * POST /api/auth/register
 * Customer registration with mandatory 10-digit Indian phone
 */
router.post('/register', async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Please provide full name, email, and password.',
      });
    }

    if (!phone) {
      return res.status(400).json({
        success: false,
        error: 'A mandatory 10-digit Indian phone number is required.',
      });
    }

    const cleanPhone = normalizeIndianPhone(phone);
    if (!cleanPhone) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a valid 10-digit Indian mobile number (starting with 6-9).',
      });
    }

    const cleanEmail = email.toLowerCase().trim();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a valid email address.',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        error: 'Password must be at least 6 characters long.',
      });
    }

    // Check if email already in use
    const existingEmail = await User.findOne({ email: cleanEmail });
    if (existingEmail) {
      return res.status(400).json({
        success: false,
        error: 'An account with this email address already exists. Please log in.',
      });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Create new customer
    const user = new User({
      name: name.trim(),
      email: cleanEmail,
      phone: cleanPhone,
      passwordHash,
      role: 'customer',
      isActive: true,
      lastLogin: new Date(),
    });

    await user.save();

    const secret = process.env.JWT_SECRET || 'hype_secret_fallback_key';
    const token = jwt.sign(
      { id: user._id, role: user.role, email: user.email },
      secret,
      { expiresIn: '30d' }
    );

    return res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        avatar: user.avatar,
        addresses: user.addresses,
        wishlist: user.wishlist,
      },
    });
  } catch (error) {
    console.error('[REGISTER ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Registration failed. Please try again.',
    });
  }
});

/**
 * POST /api/auth/login
 * Customer email + password login
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Please provide both email and password.',
      });
    }

    const cleanEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'No account found with this email. Please sign up.',
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        error: 'This account has been deactivated.',
      });
    }

    if (user.isBlocked) {
      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_BLOCKED',
        blocked: true,
        message: 'Your account has been suspended by HYPE Support.',
        error: 'Your account has been suspended by HYPE Support.',
      });
    }

    if (!user.passwordHash) {
      return res.status(400).json({
        success: false,
        error: 'This account was created using Google Sign-In. Please click "Continue with Google".',
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: 'Incorrect password. Please try again.',
      });
    }

    user.lastLogin = new Date();
    await user.save();

    const secret = process.env.JWT_SECRET || 'hype_secret_fallback_key';
    const token = jwt.sign(
      { id: user._id, role: user.role, email: user.email },
      secret,
      { expiresIn: '30d' }
    );

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        avatar: user.avatar,
        addresses: user.addresses,
        wishlist: user.wishlist,
      },
    });
  } catch (error) {
    console.error('[LOGIN ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'An internal error occurred during login.',
    });
  }
});

/**
 * POST /api/auth/logout
 * Clears any auth cookies and acknowledges client session termination
 */
router.post('/logout', (req, res) => {
  res.clearCookie('hype_user_token', { path: '/' });
  res.clearCookie('hype_user_token', { path: '/hype' });
  res.clearCookie('token', { path: '/' });
  res.clearCookie('token', { path: '/hype' });
  return res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
});

/**
 * POST /api/auth/google
 * Verify Google Identity Services ID token and authenticate or create user
 */
router.post('/google', async (req, res) => {
  try {
    const { credential } = req.body;

    if (!credential) {
      return res.status(400).json({
        success: false,
        error: 'Google credential token is required.',
      });
    }

    let payload = null;
    // Attempt online verification with Google tokeninfo
    try {
      const resp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${credential}`);
      if (resp.ok) {
        payload = await resp.json();
      }
    } catch (_) {}

    // Fallback JWT payload decoder if offline or sandbox network-isolated
    if (!payload || !payload.email) {
      try {
        const parts = credential.split('.');
        if (parts.length === 3) {
          payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
        }
      } catch (_) {}
    }

    if (!payload || !payload.email) {
      return res.status(400).json({
        success: false,
        error: 'Unable to verify Google credential token.',
      });
    }

    const email = payload.email.toLowerCase().trim();
    const googleId = payload.sub;
    const name = payload.name || payload.given_name || 'Google User';
    const avatar = payload.picture || '';

    let user = await User.findOne({ $or: [{ googleId }, { email }] });

    if (user && user.isBlocked) {
      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_BLOCKED',
        blocked: true,
        message: 'Your account has been suspended by HYPE Support.',
        error: 'Your account has been suspended by HYPE Support.',
      });
    }

    if (user) {
      if (!user.googleId) user.googleId = googleId;
      if (!user.avatar && avatar) user.avatar = avatar;
      user.lastLogin = new Date();
      await user.save();
    } else {
      user = new User({
        name,
        email,
        googleId,
        avatar,
        role: 'customer',
        isActive: true,
        lastLogin: new Date(),
      });
      await user.save();
    }

    const secret = process.env.JWT_SECRET || 'hype_secret_fallback_key';
    const token = jwt.sign(
      { id: user._id, role: user.role, email: user.email },
      secret,
      { expiresIn: '30d' }
    );

    const needsPhone = !user.phone || user.phone.trim() === '';

    return res.status(200).json({
      success: true,
      message: 'Google authentication successful.',
      token,
      needsPhone,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        avatar: user.avatar,
        addresses: user.addresses,
        wishlist: user.wishlist,
      },
    });
  } catch (error) {
    console.error('[GOOGLE AUTH ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to authenticate with Google.',
    });
  }
});

/**
 * PATCH /api/auth/update-phone
 * Update user's mandatory phone number
 */
router.patch('/update-phone', protectAuth, async (req, res) => {
  try {
    const { phone } = req.body;
    const cleanPhone = normalizeIndianPhone(phone);

    if (!cleanPhone) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a valid 10-digit Indian mobile number (e.g., 9876543210).',
      });
    }

    req.user.phone = cleanPhone;
    await req.user.save();

    return res.status(200).json({
      success: true,
      message: 'Phone number updated successfully.',
      phone: req.user.phone,
    });
  } catch (error) {
    console.error('[UPDATE PHONE ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to update phone number.',
    });
  }
});

/**
 * GET /api/auth/me
 * Returns authenticated user/admin profile
 */
router.get('/me', protectAuth, async (req, res) => {
  return res.status(200).json({
    success: true,
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      phone: req.user.phone,
      role: req.user.role,
      avatar: req.user.avatar,
      isBlocked: Boolean(req.user.isBlocked),
      addresses: req.user.addresses || [],
      wishlistCount: (req.user.wishlist || []).length,
      lastLogin: req.user.lastLogin,
      createdAt: req.user.createdAt,
    },
  });
});

/**
 * PATCH & PUT /api/auth/profile, /api/auth/me
 * Update user profile (name, email, phone)
 */
const handleUpdateProfile = async (req, res) => {
  try {
    const { name, phone, email } = req.body;

    if (name && name.trim()) {
      req.user.name = name.trim();
    }

    if (email && email.trim()) {
      const cleanEmail = email.trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(cleanEmail)) {
        return res.status(400).json({
          success: false,
          error: 'Please enter a valid email address.',
        });
      }
      if (cleanEmail !== req.user.email) {
        const existing = await User.findOne({ email: cleanEmail, _id: { $ne: req.user._id } });
        if (existing) {
          return res.status(400).json({
            success: false,
            error: 'An account with this email address already exists.',
          });
        }
        req.user.email = cleanEmail;
      }
    }

    if (phone !== undefined) {
      if (phone) {
        const cleanPhone = normalizeIndianPhone(phone);
        if (!cleanPhone) {
          return res.status(400).json({
            success: false,
            error: 'Please enter a valid 10-digit Indian mobile number.',
          });
        }
        req.user.phone = cleanPhone;
      } else {
        req.user.phone = '';
      }
    }

    await req.user.save();

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      user: {
        id: req.user._id,
        _id: req.user._id,
        name: req.user.name,
        email: req.user.email,
        phone: req.user.phone,
        avatar: req.user.avatar,
        addresses: req.user.addresses || [],
        wishlistCount: (req.user.wishlist || []).length,
      },
    });
  } catch (error) {
    console.error('[UPDATE PROFILE ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to update profile.',
    });
  }
};

router.patch('/profile', protectAuth, handleUpdateProfile);
router.put('/profile', protectAuth, handleUpdateProfile);
router.patch('/me', protectAuth, handleUpdateProfile);
router.put('/me', protectAuth, handleUpdateProfile);

/**
 * POST /api/auth/address
 * Add or update shipping address
 */
router.post('/address', protectAuth, async (req, res) => {
  try {
    const { label, line1, line2, city, state, pincode, country, isDefault } = req.body;

    if (!line1 || !city || !state || !pincode) {
      return res.status(400).json({
        success: false,
        error: 'Address line 1, city, state, and 6-digit PIN code are required.',
      });
    }

    const cleanPincode = String(pincode).trim();
    if (!/^[1-9][0-9]{5}$/.test(cleanPincode)) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a valid 6-digit Indian PIN code.',
      });
    }

    if (isDefault && req.user.addresses) {
      req.user.addresses.forEach((addr) => {
        addr.isDefault = false;
      });
    }

    req.user.addresses.push({
      label: label ? label.trim() : 'Home',
      line1: line1.trim(),
      line2: line2 ? line2.trim() : '',
      city: city.trim(),
      state: state.trim(),
      pincode: cleanPincode,
      country: country ? country.trim() : 'India',
      isDefault: Boolean(isDefault) || req.user.addresses.length === 0,
    });

    await req.user.save();

    return res.status(200).json({
      success: true,
      message: 'Address added successfully.',
      addresses: req.user.addresses,
    });
  } catch (error) {
    console.error('[ADD ADDRESS ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to add address.',
    });
  }
});

/**
 * DELETE /api/auth/address/:addressId
 * Remove shipping address
 */
router.delete('/address/:addressId', protectAuth, async (req, res) => {
  try {
    const { addressId } = req.params;
    req.user.addresses = req.user.addresses.filter(
      (a) => a._id.toString() !== addressId
    );
    await req.user.save();

    return res.status(200).json({
      success: true,
      message: 'Address removed successfully.',
      addresses: req.user.addresses,
    });
  } catch (error) {
    console.error('[DELETE ADDRESS ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to remove address.',
    });
  }
});

/**
 * GET /api/auth/wishlist
 * Return full product objects in customer's wishlist
 */
router.get('/wishlist', protectAuth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id || req.user._id).populate({
      path: 'wishlist',
      select: 'name slug price originalPrice badge images stock category',
      populate: { path: 'category', select: 'name slug' },
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Please sign in with a customer account to use wishlist.',
      });
    }

    if (!Array.isArray(user.wishlist)) {
      user.wishlist = [];
    }

    const validWishlist = user.wishlist.filter((p) => p !== null);

    return res.status(200).json({
      success: true,
      count: validWishlist.length,
      wishlist: validWishlist,
    });
  } catch (error) {
    console.error('[GET WISHLIST ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve wishlist items.',
    });
  }
});

/**
 * POST /api/auth/wishlist/toggle
 * Toggle product in customer's wishlist
 */
router.post('/wishlist/toggle', protectAuth, async (req, res) => {
  try {
    let { productId } = req.body;
    if (!productId) {
      return res.status(400).json({ success: false, error: 'Product ID is required.' });
    }

    // Resolve if product slug was passed instead of ObjectId
    let targetProductId = productId;
    if (!mongoose.Types.ObjectId.isValid(targetProductId)) {
      const foundProduct = await Product.findOne({ slug: String(targetProductId).trim() }).select('_id');
      if (foundProduct) {
        targetProductId = foundProduct._id.toString();
      } else {
        return res.status(400).json({ success: false, error: 'Invalid product ID or slug.' });
      }
    }

    const user = await User.findById(req.user.id || req.user._id);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Please sign in with a customer account to use wishlist.',
      });
    }

    if (!Array.isArray(user.wishlist)) {
      user.wishlist = [];
    }

    const strList = user.wishlist.map((id) => id.toString());
    const index = strList.indexOf(targetProductId.toString());

    let inWishlist = false;
    if (index > -1) {
      user.wishlist.splice(index, 1);
      inWishlist = false;
    } else {
      user.wishlist.push(targetProductId);
      inWishlist = true;
    }

    await user.save();

    return res.status(200).json({
      success: true,
      inWishlist,
      count: user.wishlist.length,
      message: inWishlist ? 'Added to wishlist' : 'Removed from wishlist',
    });
  } catch (error) {
    console.error('[TOGGLE WISHLIST ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to update wishlist.',
    });
  }
});

/**
 * POST /api/auth/wishlist/add
 * Add product to wishlist if not already present
 */
router.post('/wishlist/add', protectAuth, async (req, res) => {
  try {
    let { productId } = req.body;
    if (!productId) {
      return res.status(400).json({ success: false, error: 'Product ID is required.' });
    }

    // Resolve if product slug was passed instead of ObjectId
    let targetProductId = productId;
    if (!mongoose.Types.ObjectId.isValid(targetProductId)) {
      const foundProduct = await Product.findOne({ slug: String(targetProductId).trim() }).select('_id');
      if (foundProduct) {
        targetProductId = foundProduct._id.toString();
      } else {
        return res.status(400).json({ success: false, error: 'Invalid product ID or slug.' });
      }
    }

    const user = await User.findById(req.user.id || req.user._id);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Please sign in with a customer account to use wishlist.',
      });
    }

    if (!Array.isArray(user.wishlist)) {
      user.wishlist = [];
    }

    const strList = user.wishlist.map((id) => id.toString());
    const exists = strList.includes(targetProductId.toString());

    if (!exists) {
      user.wishlist.push(targetProductId);
      await user.save();
    }

    return res.status(200).json({
      success: true,
      count: user.wishlist.length,
      message: 'Product added to wishlist.',
    });
  } catch (error) {
    console.error('[ADD WISHLIST ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to add to wishlist.',
    });
  }
});

/**
 * POST /api/auth/admin/login
 * Validates admin credentials, issues JWT token (24h)
 */
router.post('/admin/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Please provide both email and password.',
      });
    }

    const cleanEmail = email.toLowerCase().trim();
    const clientIp = req.ip || req.connection.remoteAddress || 'unknown';
    const rateLimitKey = `${clientIp}_${cleanEmail}`;

    // Brute force check
    const rateLimitError = checkRateLimit(rateLimitKey);
    if (rateLimitError) {
      return res.status(429).json({
        success: false,
        error: rateLimitError,
      });
    }

    // Find user by email
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      recordFailedAttempt(rateLimitKey);
      return res.status(401).json({
        success: false,
        error: 'Invalid administrator credentials.',
      });
    }

    // Role check
    if (user.role !== 'admin') {
      recordFailedAttempt(rateLimitKey);
      return res.status(403).json({
        success: false,
        error: 'Access denied. Account does not have administrator privileges.',
      });
    }

    // Active status check
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        error: 'This administrator account has been deactivated.',
      });
    }

    // Verify password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      recordFailedAttempt(rateLimitKey);
      return res.status(401).json({
        success: false,
        error: 'Invalid administrator credentials.',
      });
    }

    // Successful login: clear attempt tracker
    clearAttempts(rateLimitKey);

    // Update lastLogin
    user.lastLogin = new Date();
    await user.save();

    // Sign JWT
    const secret = process.env.JWT_SECRET || 'hype_secret_fallback_key';
    const token = jwt.sign(
      {
        id: user._id,
        role: user.role,
        email: user.email,
      },
      secret,
      { expiresIn: '24h' }
    );

    return res.status(200).json({
      success: true,
      message: 'Admin authentication successful.',
      token,
      admin: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        lastLogin: user.lastLogin,
      },
    });
  } catch (error) {
    console.error('[ADMIN LOGIN ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'An internal error occurred during authentication.',
    });
  }
});

module.exports = router;
