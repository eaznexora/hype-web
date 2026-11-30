const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * Middleware: Verify JWT and ensure user has 'admin' role
 */
async function protectAdmin(req, res, next) {
  try {
    let token;
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'Authentication failed. Bearer token missing.',
      });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      console.error('[AUTH ERROR] JWT_SECRET is not set in environment.');
      return res.status(500).json({
        success: false,
        error: 'Internal server authentication error.',
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, secret);
    } catch (err) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired session token. Please log in again.',
      });
    }

    const user = await User.findById(decoded.id);

    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        error: 'User account not found or deactivated.',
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

    if (user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Access denied. Administrator privileges required.',
      });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('[AUTH MIDDLEWARE ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to authenticate user.',
    });
  }
}

/**
 * Middleware: Verify JWT for any active user (customer or admin)
 */
async function protectAuth(req, res, next) {
  try {
    let token;
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required. Bearer token missing.',
      });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return res.status(500).json({
        success: false,
        error: 'Internal server authentication error.',
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, secret);
    } catch (err) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired session token.',
      });
    }

    const user = await User.findById(decoded.id);
    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        error: 'User account not found or deactivated.',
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

    req.user = user;
    next();
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Authentication failed.',
    });
  }
}

/**
 * Middleware: Optional JWT check. If valid Bearer token provided, populates req.user.
 * If not present or invalid, proceeds without error (req.user = null).
 */
async function optionalAuth(req, res, next) {
  try {
    let token;
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }

    if (token) {
      const secret = process.env.JWT_SECRET;
      if (secret) {
        try {
          const decoded = jwt.verify(token, secret);
          const user = await User.findById(decoded.id);
          if (user && user.isActive) {
            if (user.isBlocked) {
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
        } catch (_) {}
      }
    }
  } catch (_) {}
  next();
}

module.exports = {
  protectAdmin,
  protectAuth,
  optionalAuth,
};
