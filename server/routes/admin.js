const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const AdmZip = require('adm-zip');
const { parse: parseCsv } = require('csv-parse/sync');
const { protectAdmin } = require('../middleware/auth');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Order = require('../models/Order');
const Banner = require('../models/Banner');
const AttentionBanner = require('../models/AttentionBanner');
const HomepageSection = require('../models/HomepageSection');
const CartActivity = require('../models/CartActivity');
const User = require('../models/User');
const Inquiry = require('../models/Inquiry');
const Subscriber = require('../models/Subscriber');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const Admin = require('../models/Admin');
const SiteSettings = require('../models/SiteSettings');
const Review = require('../models/Review');
const { resolveHomepageLayout, extractPromoBadgeSettings } = require('../utils/homepageLayout');
const {
  idToStr,
  buildCategoryTree,
  collectDescendantIds,
  resolveProductCategoryChain,
} = require('../utils/categoryTree');
const {
  normalizeSizePricingArray,
  parseSizesAndPricingInput,
  serializeSizesWithPricing,
} = require('../utils/productPricing');

const router = express.Router();

// Multer Storage Configuration for Product Images
const uploadDir = path.join(__dirname, '../../assets/images/products');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    const uniqueIndex = Math.round(Math.random() * 1e4);
    const uniqueName = `hype-${Date.now()}-${uniqueIndex}${ext}`;
    cb(null, uniqueName);
  },
});

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/webp',
  'image/svg+xml',
  'image/avif',
  'image/heic',
  'image/heif',
  'image/gif',
]);

const ALLOWED_IMAGE_EXTS = new Set([
  '.jpg',
  '.jpeg',
  '.jfif',
  '.png',
  '.webp',
  '.svg',
  '.avif',
  '.heic',
  '.heif',
  '.gif',
]);

function imageFileFilter(req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = String(file.mimetype || '').toLowerCase();
  if (mime.startsWith('image/') || ALLOWED_IMAGE_MIMES.has(mime) || ALLOWED_IMAGE_EXTS.has(ext)) {
    return cb(null, true);
  }
  cb(new Error('Only image files (JPG, JPEG, JFIF, PNG, WEBP, AVIF, HEIC, HEIF, SVG, GIF) are allowed.'));
}

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB per file
  fileFilter: imageFileFilter,
});

const handleProductUpload = (req, res, next) => {
  upload.array('images', 4)(req, res, (err) => {
    if (err) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const msg =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'Image file is too large (max 10MB).'
          : err.message || 'Image upload failed.';
      return res.status(status).json({
        success: false,
        message: msg,
        error: msg,
      });
    }
    next();
  });
};

// Multer Storage Configuration for Homepage Hero & Showcase Banners
const bannerUploadDir = path.join(__dirname, '../../assets/images/banners');
if (!fs.existsSync(bannerUploadDir)) {
  fs.mkdirSync(bannerUploadDir, { recursive: true });
}

const bannerStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, bannerUploadDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    const slot = req.params.slotNumber || '1';
    const field = file.fieldname || 'banner';
    const uniqueIndex = Math.round(Math.random() * 1e4);
    const uniqueName = `hero-${slot}-${field}-${Date.now()}-${uniqueIndex}${ext}`;
    cb(null, uniqueName);
  },
});

const uploadBanner = multer({
  storage: bannerStorage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB
  fileFilter: imageFileFilter,
});

const ALL_ADMIN_SECTIONS = [
  'dashboard', 'categories', 'products', 'orders', 'cart-activity',
  'users', 'inquiries', 'inventory', 'analytics', 'banners', 'settings'
];

// POST /api/admin/login (supports both superadmin User and subadmin Admin accounts)
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Please provide both email and password.' });
    }
    const cleanEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: cleanEmail });
    const adminDoc = await Admin.findOne({ email: cleanEmail });

    if (!user && !adminDoc) {
      return res.status(401).json({ success: false, error: 'Invalid administrator credentials.' });
    }

    if (adminDoc && !adminDoc.isActive) {
      return res.status(403).json({ success: false, error: 'This administrator account has been deactivated.' });
    }

    if (user && user.role !== 'admin') {
      return res.status(403).json({ success: false, error: 'Access denied. Account does not have administrator privileges.' });
    }

    const isMatch = adminDoc
      ? await adminDoc.comparePassword(password)
      : await user.comparePassword(password);

    if (!isMatch) {
      return res.status(401).json({ success: false, error: 'Invalid administrator credentials.' });
    }

    const role = adminDoc ? adminDoc.role : 'superadmin';
    const permissions = role === 'superadmin' ? ALL_ADMIN_SECTIONS : (adminDoc.permissions || []);
    const tokenUserId = user ? user._id : adminDoc._id;
    const secret = process.env.JWT_SECRET;
    const token = jwt.sign(
      { id: tokenUserId, role: 'admin', adminRole: role, permissions },
      secret,
      { expiresIn: '24h' }
    );

    const adminPayload = {
      id: tokenUserId,
      name: adminDoc ? (adminDoc.name || cleanEmail.split('@')[0]) : (user ? user.name : cleanEmail.split('@')[0]),
      email: cleanEmail,
      role,
      permissions,
    };

    return res.json({
      success: true,
      token,
      admin: adminPayload,
      user: adminPayload,
    });
  } catch (err) {
    console.error('[Admin Login Error]:', err);
    return res.status(500).json({ success: false, error: 'Failed to authenticate administrator.' });
  }
});

// Apply protectAdmin to all admin endpoints
router.use(protectAdmin);

// GET /api/admin/me - return live role & permissions for the authenticated admin
router.get('/me', async (req, res) => {
  try {
    const adminDoc = req.user && req.user.email
      ? await Admin.findOne({ email: req.user.email.toLowerCase() }).select('-password')
      : null;
    const role = adminDoc ? adminDoc.role : (req.adminRole || 'superadmin');
    const permissions = role === 'superadmin'
      ? ALL_ADMIN_SECTIONS
      : (adminDoc ? adminDoc.permissions : (req.adminPermissions || []));
    const userObj = {
      id: req.user ? req.user._id : (adminDoc ? adminDoc._id : null),
      name: (adminDoc && adminDoc.name) || (req.user && req.user.name) || 'HYPE Admin',
      email: (adminDoc && adminDoc.email) || (req.user && req.user.email) || '',
      role,
      permissions,
    };
    return res.json({ success: true, admin: userObj, user: userObj });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Enforce section-level permissions for subadmins
router.use(async (req, res, next) => {
  try {
    const adminDoc = await Admin.findOne({ email: (req.user.email || '').toLowerCase() }).lean();
    if (!adminDoc || adminDoc.role === 'superadmin') {
      req.adminRole = 'superadmin';
      req.adminPermissions = ALL_ADMIN_SECTIONS;
      return next();
    }

    req.adminRole = 'subadmin';
    req.adminPermissions = Array.isArray(adminDoc.permissions) ? adminDoc.permissions : [];

    const p = req.path.toLowerCase();
    let requiredSection = null;
    if (p.startsWith('/stats')) requiredSection = 'dashboard';
    else if (p.startsWith('/analytics')) requiredSection = 'analytics';
    else if (p.startsWith('/products') || p.startsWith('/upload')) requiredSection = 'products';
    else if (p.startsWith('/categories')) requiredSection = 'categories';
    else if (p.startsWith('/orders')) requiredSection = 'orders';
    else if (p.startsWith('/cart-activity')) requiredSection = 'cart-activity';
    else if (p.startsWith('/users')) requiredSection = 'users';
    else if (p.startsWith('/inquiries') || p.startsWith('/subscribers')) requiredSection = 'inquiries';
    else if (p.startsWith('/inventory')) requiredSection = 'inventory';
    else if (p.startsWith('/banners') || p.startsWith('/attention-banners') || p.startsWith('/homepage-sections') || p.startsWith('/homepage-layout')) requiredSection = 'banners';
    else if (p.startsWith('/settings') || p.startsWith('/subadmins')) requiredSection = 'settings';

    if (p.startsWith('/subadmins')) {
      return res.status(403).json({ success: false, error: 'Only superadmin can manage sub-admins.' });
    }

    if (requiredSection && !req.adminPermissions.includes(requiredSection)) {
      return res.status(403).json({ success: false, error: `Access denied for section: ${requiredSection}` });
    }
    return next();
  } catch (err) {
    return next();
  }
});

// ==========================================================================
// 1. DASHBOARD METRICS & STATS
// ==========================================================================
router.get('/stats', async (req, res) => {
  try {
    // Orders aggregation for Revenue & Status
    const orders = await Order.find().sort({ createdAt: -1 });

    const totalOrders = orders.length;
    const totalRevenue = orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    const pendingOrders = orders.filter((o) =>
      ['pending', 'processing'].includes(o.orderStatus)
    ).length;
    const aov = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;

    // Products statistics
    const totalProducts = await Product.countDocuments();
    const lowStockProducts = await Product.countDocuments({ stock: { $lte: 20 } });
    const totalCategories = await Category.countDocuments();

    // Category distribution
    const categories = await Category.find();
    const productsByCategory = await Product.aggregate([
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]);

    const catMap = {};
    productsByCategory.forEach((item) => {
      if (item._id) catMap[item._id.toString()] = item.count;
    });

    const categoryDistribution = categories.map((c) => {
      const count = catMap[c._id.toString()] || 0;
      const pct = totalProducts > 0 ? Math.round((count / totalProducts) * 100) : 0;
      return {
        id: c._id,
        name: c.name,
        slug: c.slug,
        count,
        percentage: pct,
      };
    });

    // Recent 5 orders
    const recentOrders = orders.slice(0, 5).map((o) => ({
      id: o._id,
      orderNumber: o.orderNumber,
      customer: o.customer?.name || o.shippingAddress?.fullName || 'Customer',
      email: o.customer?.email || '',
      itemsCount: Array.isArray(o.items) ? o.items.length : 0,
      total: o.totalAmount,
      date: o.createdAt,
      orderStatus: o.status || o.orderStatus || 'Pending',
      paymentStatus: o.paymentStatus || 'Pending',
    }));

    // Recent activity audit
    const recentActivities = [
      { text: `Live DB "${mongoose.connection.name}" connected and verified.`, time: 'System Active' },
      ...recentOrders.slice(0, 3).map((o) => ({
        text: `Order #${o.orderNumber} placed by ${o.customer} (₹${(o.total || 0).toLocaleString('en-IN')})`,
        time: new Date(o.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      })),
    ];

    return res.status(200).json({
      success: true,
      stats: {
        totalRevenue,
        totalOrders,
        pendingOrders,
        aov,
        totalProducts,
        lowStockProducts,
        totalCategories,
        categoryDistribution,
        recentOrders,
        recentActivities,
      },
    });
  } catch (error) {
    console.error('[ADMIN STATS ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to aggregate administrative statistics.',
    });
  }
});

/**
 * GET /api/admin/analytics
 * Real-Time Store Analytics & Performance Metrics
 * Query Params: ?range=7d|30d|90d|all (default: 30d)
 */
router.get('/analytics', async (req, res) => {
  try {
    const { range = '30d' } = req.query;

    const now = new Date();
    let startDate = new Date();
    if (range === '7d') {
      startDate.setDate(now.getDate() - 7);
    } else if (range === '30d') {
      startDate.setDate(now.getDate() - 30);
    } else if (range === '90d') {
      startDate.setDate(now.getDate() - 90);
    } else if (range === 'all') {
      startDate = new Date(0); // Beginning of time
    } else {
      startDate.setDate(now.getDate() - 30);
    }

    // 1. Fetch live collections from hype-ecommerce
    const dateQuery = range === 'all' ? {} : { createdAt: { $gte: startDate } };
    const [rangeOrders, allOrders, allProducts, allCategories, allUsers, cartActivities] = await Promise.all([
      Order.find(dateQuery).sort({ createdAt: -1 }).lean(),
      Order.find().lean(),
      Product.find().populate('category', 'name slug').lean(),
      Category.find().lean(),
      User.find({ role: { $ne: 'admin' } }).lean(),
      CartActivity.find().lean(),
    ]);

    // 2. Core Revenue & Order Metrics
    let totalRevenue = 0;
    let gmv = 0;
    const totalOrders = rangeOrders.length;
    let deliveredOrders = 0;
    let pendingOrders = 0;
    let cancelledOrders = 0;
    let confirmedOrders = 0;
    let processingOrders = 0;
    let shippedOrders = 0;

    const statusCounts = {
      pending: 0,
      confirmed: 0,
      processing: 0,
      shipped: 0,
      delivered: 0,
      cancelled: 0,
    };

    const paymentMethods = {
      upi: { count: 0, volume: 0 },
      card: { count: 0, volume: 0 },
      cod: { count: 0, volume: 0 },
    };

    // Category aggregation map
    const catMap = new Map();
    allCategories.forEach((c) => {
      catMap.set(String(c._id), { name: c.name, slug: c.slug, revenue: 0, unitsSold: 0 });
    });

    // Product aggregation map
    const prodMap = new Map();
    allProducts.forEach((p) => {
      prodMap.set(String(p._id), {
        _id: p._id,
        title: p.name,
        image: Array.isArray(p.images) && p.images[0] ? p.images[0] : '',
        currentStock: p.stock || 0,
        unitsSold: 0,
        revenue: 0,
        category: p.category?.name || 'Uncategorized',
      });
    });

    // Time-series daily map
    const dailyMap = new Map();
    if (range === '7d' || range === '30d') {
      const numDays = range === '7d' ? 7 : 30;
      for (let i = numDays - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const yyyyMmDd = d.toISOString().split('T')[0];
        dailyMap.set(yyyyMmDd, { date: yyyyMmDd, revenue: 0, ordersCount: 0 });
      }
    }

    rangeOrders.forEach((o) => {
      const st = (o.status || o.orderStatus || 'Pending').toLowerCase();
      const amount = Number(o.totalAmount) || 0;
      gmv += amount;

      if (st === 'cancelled') {
        cancelledOrders++;
        statusCounts.cancelled++;
      } else {
        totalRevenue += amount;
        if (st === 'delivered') {
          deliveredOrders++;
          statusCounts.delivered++;
        } else if (st === 'confirmed') {
          confirmedOrders++;
          statusCounts.confirmed++;
        } else if (st === 'processing') {
          processingOrders++;
          statusCounts.processing++;
        } else if (st === 'shipped') {
          shippedOrders++;
          statusCounts.shipped++;
        } else {
          pendingOrders++;
          statusCounts.pending++;
        }

        // Daily time series
        const dayStr = new Date(o.createdAt).toISOString().split('T')[0];
        if (!dailyMap.has(dayStr)) {
          dailyMap.set(dayStr, { date: dayStr, revenue: 0, ordersCount: 0 });
        }
        const dayEntry = dailyMap.get(dayStr);
        dayEntry.revenue += amount;
        dayEntry.ordersCount += 1;

        // Payment method breakdown
        const pm = (o.paymentMethod || 'COD').toLowerCase();
        if (pm === 'upi') {
          paymentMethods.upi.count++;
          paymentMethods.upi.volume += amount;
        } else if (pm === 'card') {
          paymentMethods.card.count++;
          paymentMethods.card.volume += amount;
        } else {
          paymentMethods.cod.count++;
          paymentMethods.cod.volume += amount;
        }

        // Line items analysis
        if (Array.isArray(o.items)) {
          o.items.forEach((it) => {
            const pId = String(it.productId || '');
            const qty = Number(it.quantity) || 1;
            const price = Number(it.price) || 0;
            const lineRev = price * qty;

            if (prodMap.has(pId)) {
              const pe = prodMap.get(pId);
              pe.unitsSold += qty;
              pe.revenue += lineRev;
            } else {
              const matchingProd = allProducts.find(
                (p) => p.name.toLowerCase() === (it.title || it.name || '').toLowerCase()
              );
              if (matchingProd && prodMap.has(String(matchingProd._id))) {
                const pe = prodMap.get(String(matchingProd._id));
                pe.unitsSold += qty;
                pe.revenue += lineRev;
              }
            }
          });
        }
      }
    });

    // Populate category sales from products
    prodMap.forEach((p) => {
      if (p.unitsSold > 0 || p.revenue > 0) {
        const prodDoc = allProducts.find((ap) => String(ap._id) === String(p._id));
        if (prodDoc && prodDoc.category) {
          const cId = String(prodDoc.category._id || prodDoc.category);
          if (catMap.has(cId)) {
            const ce = catMap.get(cId);
            ce.revenue += p.revenue;
            ce.unitsSold += p.unitsSold;
          }
        }
      }
    });

    // AOV
    const successfulOrdersCount = totalOrders - cancelledOrders;
    const aov = successfulOrdersCount > 0 ? Math.round(totalRevenue / successfulOrdersCount) : 0;

    // Cart metrics
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    let activeCarts = 0;
    let abandonedCarts2h = 0;
    let recoverableValue = 0;

    cartActivities.forEach((c) => {
      if (c.status === 'active') {
        if (new Date(c.lastActivityAt) <= twoHoursAgo) {
          abandonedCarts2h++;
          recoverableValue += Number(c.cartTotal) || 0;
        } else {
          activeCarts++;
        }
      }
    });

    const totalCartsLogged = cartActivities.length;
    const conversionDenominator = totalOrders + totalCartsLogged;
    const conversionRate =
      conversionDenominator > 0
        ? Number(((totalOrders / conversionDenominator) * 100).toFixed(1))
        : 0;

    // Time series
    const timeSeries = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    // Category sales
    const totalCatRevenue = Array.from(catMap.values()).reduce((sum, c) => sum + c.revenue, 0) || totalRevenue || 1;
    const categorySales = Array.from(catMap.values())
      .map((c) => ({
        ...c,
        sharePercent: Math.round((c.revenue / totalCatRevenue) * 100),
      }))
      .sort((a, b) => b.revenue - a.revenue);

    // Top 5 products
    const topProducts = Array.from(prodMap.values())
      .sort((a, b) => (b.unitsSold !== a.unitsSold ? b.unitsSold - a.unitsSold : b.revenue - a.revenue))
      .slice(0, 5);

    // Customer metrics
    const totalCustomers = allUsers.length;
    const userOrderCounts = new Map();
    allOrders.forEach((o) => {
      const uId = o.userId ? String(o.userId) : (o.customer?.email || '');
      if (uId) {
        userOrderCounts.set(uId, (userOrderCounts.get(uId) || 0) + 1);
      }
    });
    let repeatBuyers = 0;
    userOrderCounts.forEach((cnt) => {
      if (cnt >= 2) repeatBuyers++;
    });

    const payload = {
      success: true,
      range,
      kpis: {
        totalRevenue,
        netRevenue: totalRevenue,
        gmv,
        aov,
        totalOrders,
        deliveredOrders,
        pendingOrders,
        cancelledOrders,
        conversionRate,
      },
      timeSeries,
      categorySales,
      topProducts,
      topSellingProducts: topProducts,
      breakdown: {
        paymentMethods,
        statusCounts,
      },
      paymentMix: [
        { method: 'UPI', count: paymentMethods.upi.count, volume: paymentMethods.upi.volume, sharePercent: totalRevenue > 0 ? Math.round((paymentMethods.upi.volume / totalRevenue) * 100) : 0 },
        { method: 'Card', count: paymentMethods.card.count, volume: paymentMethods.card.volume, sharePercent: totalRevenue > 0 ? Math.round((paymentMethods.card.volume / totalRevenue) * 100) : 0 },
        { method: 'COD', count: paymentMethods.cod.count, volume: paymentMethods.cod.volume, sharePercent: totalRevenue > 0 ? Math.round((paymentMethods.cod.volume / totalRevenue) * 100) : 0 },
      ],
      customers: {
        totalCustomers,
        repeatBuyers,
        activeCarts,
        abandonedCarts2h,
        recoverableValue,
      },
    };
    payload.analytics = { ...payload };

    return res.status(200).json(payload);
  } catch (err) {
    console.error('[ADMIN ANALYTICS ERROR]:', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to compute store analytics.',
    });
  }
});

// ==========================================================================
// 2. PRODUCTS CRUD
// ==========================================================================

/**
 * GET /api/admin/products
 * Fetch all products with category populated, search, filter, and pagination
 */
router.get('/products', async (req, res) => {
  try {
    const { category, search, status } = req.query;
    const filter = {};

    if (category && category !== 'all') {
      const allCats = await Category.find().lean();
      const catDoc = allCats.find(
        (c) =>
          c.slug === category ||
          (mongoose.Types.ObjectId.isValid(category) && c._id.toString() === category)
      );
      if (catDoc) {
        const descendantIds = collectDescendantIds(catDoc, allCats);
        filter.$and = filter.$and || [];
        filter.$and.push({
          $or: [
            { category: { $in: descendantIds } },
            { subcategory: { $in: descendantIds } },
            { subSubcategory: { $in: descendantIds } },
          ],
        });
      }
    }

    if (status === 'low-stock') {
      filter.stock = { $lte: 20 };
    } else if (status === 'out-of-stock') {
      filter.stock = 0;
    } else if (status === 'in-stock') {
      filter.stock = { $gt: 20 };
    }

    if (search) {
      const searchRegex = new RegExp(search.trim(), 'i');
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          { name: searchRegex },
          { slug: searchRegex },
        ],
      });
    }

    const products = await Product.find(filter)
      .populate('category', 'name slug level parent cardImage')
      .populate('subcategory', 'name slug level parent cardImage')
      .populate('subSubcategory', 'name slug level parent cardImage')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: products.length,
      products,
    });
  } catch (error) {
    console.error('[ADMIN GET PRODUCTS ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve products.',
    });
  }
});

/**
 * Helper: Generate unique slug
 */
async function generateUniqueSlug(baseName, existingId = null) {
  let baseSlug = baseName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  if (!baseSlug) baseSlug = 'product';

  let uniqueSlug = baseSlug;
  let counter = 1;

  while (true) {
    const query = { slug: uniqueSlug };
    if (existingId) {
      query._id = { $ne: existingId };
    }
    const existing = await Product.findOne(query);
    if (!existing) break;
    if (counter === 1) {
      uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
    } else {
      uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}-${counter}`;
    }
    counter += 1;
  }

  return uniqueSlug;
}

/**
 * Helper: Parse and normalize SEO metadata from request body
 */
function parseSeoPayload(body, fallbackTitle = '', fallbackDesc = '', fallbackImage = '') {
  let seo = {};
  if (body.seo) {
    if (typeof body.seo === 'string') {
      try {
        seo = JSON.parse(body.seo);
      } catch (_) {
        seo = {};
      }
    } else if (typeof body.seo === 'object' && body.seo !== null) {
      seo = { ...body.seo };
    }
  }

  const metaTitle = (seo.metaTitle !== undefined ? seo.metaTitle : (body['seo.metaTitle'] || body['seo[metaTitle]'] || body.metaTitle || '')) || '';
  const metaDescription = (seo.metaDescription !== undefined ? seo.metaDescription : (body['seo.metaDescription'] || body['seo[metaDescription]'] || body.metaDescription || '')) || '';
  let keywords = seo.keywords !== undefined ? seo.keywords : (body['seo.keywords'] || body['seo[keywords]'] || body.keywords || []);
  const ogImage = (seo.ogImage !== undefined ? seo.ogImage : (body['seo.ogImage'] || body['seo[ogImage]'] || body.ogImage || '')) || fallbackImage;
  const canonicalUrl = (seo.canonicalUrl !== undefined ? seo.canonicalUrl : (body['seo.canonicalUrl'] || body['seo[canonicalUrl]'] || body.canonicalUrl || '')) || '';
  const rawNoIndex = seo.noIndex !== undefined ? seo.noIndex : (body['seo.noIndex'] !== undefined ? body['seo.noIndex'] : (body['seo[noIndex]'] !== undefined ? body['seo[noIndex]'] : body.noIndex));
  const noIndex = rawNoIndex === true || rawNoIndex === 'true' || rawNoIndex === 1 || rawNoIndex === '1';

  if (typeof keywords === 'string') {
    try {
      const parsed = JSON.parse(keywords);
      keywords = Array.isArray(parsed) ? parsed : [parsed];
    } catch (_) {
      keywords = keywords.split(',').map((k) => k.trim()).filter(Boolean);
    }
  } else if (!Array.isArray(keywords)) {
    keywords = [];
  }

  return {
    metaTitle: String(metaTitle).trim(),
    metaDescription: String(metaDescription).trim(),
    keywords: keywords.map((k) => String(k).trim()).filter(Boolean),
    ogImage: String(ogImage).trim(),
    canonicalUrl: String(canonicalUrl).trim(),
    noIndex,
  };
}

/**
 * POST /api/admin/upload
 * Standalone multi-image upload endpoint
 */
router.post('/upload', handleProductUpload, (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ success: false, message: 'No files were uploaded.', error: 'No files were uploaded.' });
  }
  const paths = req.files.map((f) => `assets/images/products/${f.filename}`);
  return res.status(200).json({ success: true, paths });
});

// Multer configuration for Bulk Product CSV & ZIP upload
const bulkUploadMulter = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
}).fields([
  { name: 'csvFile', maxCount: 1 },
  { name: 'imagesZip', maxCount: 1 },
]);

const handleBulkUploadMulter = (req, res, next) => {
  bulkUploadMulter(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        error: err.message || 'File upload error occurred during bulk upload.',
      });
    }
    next();
  });
};

// Shared 29-Column Bulk CSV Specification & RFC-4180 Row Serializer
const BULK_CSV_HEADERS = [
  'name',
  'slug',
  'category',
  'subcategory',
  'subSubcategory',
  'price',
  'originalPrice',
  'stock',
  'description',
  'badge',
  'isTrending',
  'isActive',
  'images',
  'colorVariants',
  'sizeVariants',
  'feature1_label',
  'feature1_enabled',
  'feature2_label',
  'feature2_enabled',
  'feature3_label',
  'feature3_enabled',
  'feature4_label',
  'feature4_enabled',
  'homepageSections',
  'seo_metaTitle',
  'seo_metaDescription',
  'seo_keywords',
  'seo_canonicalUrl',
  'seo_noIndex',
];

function toCsvRow(items) {
  return items
    .map((val) => {
      const str = val === null || val === undefined ? '' : String(val);
      if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r') || str.includes(';')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    })
    .join(',');
}

/**
 * GET /api/admin/products/bulk-template
 * Download ready-to-use CSV template with all 29 standard columns and sample products
 */
router.get('/products/bulk-template', (req, res) => {
  const sampleRows = [
    [
      'HYPE Tactical Utility Sling',
      'hype-tactical-utility-sling',
      'Accessories',
      'Bags & Crossbodies',
      'Utility Slings',
      '2999',
      '3999',
      '80',
      'Weather-resistant ballistic nylon utility sling with matte hardware, quick-release buckle, and modular pocket storage.',
      'TRENDING',
      'true',
      'true',
      'sling-1.png;sling-2.png',
      '[{"name":"Obsidian Black","hex":"#111111"},{"name":"Olive Tech","hex":"#3b4232"}]',
      'Free Size',
      'Ballistic Nylon Shell',
      'true',
      'Quick-Release Strap',
      'true',
      'Water-Repellent Coating',
      'true',
      'Hidden Rear Pocket',
      'true',
      '1,2',
      'HYPE Tactical Utility Sling | Streetwear Accessories',
      'Shop the HYPE Tactical Utility Sling from our Accessories > Bags & Crossbodies > Utility Slings collection.',
      'sling bag, crossbody bag, streetwear accessories, utility sling',
      '',
      'false',
    ],
    [
      'HYPE Heavyweight Oversized Tee',
      'hype-heavyweight-oversized-tee',
      'Men',
      'Topwear',
      '',
      '2499',
      '3499',
      '100',
      'Crafted from ultra-dense 280 GSM combed cotton featuring a relaxed drop-shoulder cut and ribbed collar. Built for everyday luxury streetwear aesthetics.',
      'TRENDING',
      'true',
      'true',
      'black-tee-1.png;black-tee-2.png',
      '[{"name":"Washed Black","hex":"#1c1c1c"},{"name":"Bone White","hex":"#f5f5f0"}]',
      'S,M,L,XL,XXL',
      '280 GSM French Terry Cotton',
      'true',
      'Relaxed Drop-Shoulder Fit',
      'true',
      'Pre-shrunk Cold Machine Wash',
      'true',
      'Custom Ribbed Neck Collar',
      'true',
      '1,2',
      'HYPE Heavyweight Oversized Tee | Mens Topwear',
      'Shop the HYPE Heavyweight Oversized Tee. 280 GSM ultra-dense combed cotton with a signature boxy streetwear drape.',
      'streetwear, oversized tee, mens topwear, heavyweight cotton',
      '',
      'false',
    ],
    [
      'HYPE Retro Court Low-Top',
      'hype-retro-court-low-top',
      'Footwear',
      'Sneakers',
      'Low-Tops',
      '5499',
      '6999',
      '45',
      'Full-grain tumbled leather low-top sneaker with vintage distressed midsole, dual-density cushioning, and embossed heel tab.',
      'NEW DROP',
      'false',
      'true',
      'sneaker-low-1.png;sneaker-low-2.png',
      '[{"name":"Chalk White","hex":"#f3f4f6"},{"name":"Shadow Navy","hex":"#1e293b"}]',
      'UK7:5499|UK8:5799|UK9:5999:6999:15|UK10:5999|UK11:6299',
      'Full-Grain Leather Upper',
      'true',
      'Dual-Density Foam Insole',
      'true',
      'Stitched Cupsole Grip',
      'true',
      'Perforated Toe Box',
      'true',
      '2,3',
      'HYPE Retro Court Low-Top | Footwear Sneakers',
      'Step out in the HYPE Retro Court Low-Top from our Footwear > Sneakers > Low-Tops drop.',
      'low-top sneakers, retro sneakers, streetwear footwear, court shoes',
      '',
      'false',
    ],
  ];

  const csvContent = [toCsvRow(BULK_CSV_HEADERS), ...sampleRows.map(toCsvRow)].join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="hype-bulk-products-template.csv"');
  return res.status(200).send(csvContent);
});

/**
 * POST /api/admin/products/export-csv
 * Export selected products as RFC-4180 CSV matching the bulk-upload template format
 */
router.post('/products/export-csv', async (req, res) => {
  try {
    const rawList = Array.isArray(req.body && req.body.productIds)
      ? req.body.productIds
      : (Array.isArray(req.body && req.body.ids) ? req.body.ids : []);

    const cleanedIds = Array.from(
      new Set(rawList.map((v) => String(v || '').trim()).filter(Boolean))
    );

    if (cleanedIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Please select at least one product to export.',
      });
    }

    const objectIds = [];
    const slugs = [];
    for (const val of cleanedIds) {
      if (mongoose.Types.ObjectId.isValid(val)) {
        objectIds.push(val);
      } else {
        slugs.push(val.toLowerCase());
      }
    }

    const orConditions = [];
    if (objectIds.length > 0) orConditions.push({ _id: { $in: objectIds } });
    if (slugs.length > 0) orConditions.push({ slug: { $in: slugs } });

    const products = await Product.find(
      orConditions.length === 1 ? orConditions[0] : { $or: orConditions }
    )
      .populate('category', 'name slug level parent ancestors')
      .populate('subcategory', 'name slug level parent')
      .populate('subSubcategory', 'name slug level parent')
      .lean();

    if (!products || products.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'No matching products found for CSV export.',
      });
    }

    // Preserve user selection order where possible
    const orderRank = new Map();
    cleanedIds.forEach((val, idx) => orderRank.set(val.toLowerCase(), idx));
    products.sort((a, b) => {
      const rankA = orderRank.has(String(a._id).toLowerCase())
        ? orderRank.get(String(a._id).toLowerCase())
        : (orderRank.has(String(a.slug || '').toLowerCase()) ? orderRank.get(String(a.slug).toLowerCase()) : Number.MAX_SAFE_INTEGER);
      const rankB = orderRank.has(String(b._id).toLowerCase())
        ? orderRank.get(String(b._id).toLowerCase())
        : (orderRank.has(String(b.slug || '').toLowerCase()) ? orderRank.get(String(b.slug).toLowerCase()) : Number.MAX_SAFE_INTEGER);
      return rankA - rankB;
    });

    // Map homepage section slot numbers for each exported product
    const fetchedObjectIds = products.map((p) => p._id);
    const sections = await HomepageSection.find({ productIds: { $in: fetchedObjectIds } })
      .select('slotNumber productIds')
      .lean();

    const sectionSlotsByProdId = new Map();
    sections.forEach((sec) => {
      if (!sec || !Array.isArray(sec.productIds) || !sec.slotNumber) return;
      sec.productIds.forEach((pid) => {
        const key = String(pid);
        if (!sectionSlotsByProdId.has(key)) sectionSlotsByProdId.set(key, []);
        sectionSlotsByProdId.get(key).push(Number(sec.slotNumber));
      });
    });

    const csvRows = products.map((p) => {
      const l1Name = p.category && typeof p.category === 'object' ? (p.category.name || '') : (typeof p.category === 'string' ? p.category : '');
      const l2Name = p.subcategory && typeof p.subcategory === 'object' ? (p.subcategory.name || '') : (typeof p.subcategory === 'string' ? p.subcategory : '');
      const l3Name = p.subSubcategory && typeof p.subSubcategory === 'object' ? (p.subSubcategory.name || '') : (typeof p.subSubcategory === 'string' ? p.subSubcategory : '');

      const imagesJoined = (Array.isArray(p.images) && p.images.length > 0
        ? p.images
        : (p.image ? [p.image] : [])
      )
        .filter((img) => typeof img === 'string' && img.trim())
        .join(';');

      const colorsSerialized = Array.isArray(p.colorVariants) && p.colorVariants.length > 0
        ? JSON.stringify(
            p.colorVariants.map((c) => ({
              name: String((c && c.name) || '').trim(),
              hex: String((c && c.hex) || '#111111').trim() || '#111111',
            }))
          )
        : '';

      const sizesJoined = serializeSizesWithPricing(p);

      const feats = Array.isArray(p.features) ? p.features : [];
      const fAt = (idx) => {
        const f = feats[idx] || {};
        return {
          label: f.label ? String(f.label).trim() : '',
          enabled: f.enabled === false ? 'false' : 'true',
        };
      };
      const f1 = fAt(0);
      const f2 = fAt(1);
      const f3 = fAt(2);
      const f4 = fAt(3);

      const slotNums = Array.from(new Set(sectionSlotsByProdId.get(String(p._id)) || []))
        .sort((a, b) => a - b)
        .join(',');

      const seo = p.seo && typeof p.seo === 'object' ? p.seo : {};
      const seoKeywords = Array.isArray(seo.keywords)
        ? seo.keywords.map((k) => String(k || '').trim()).filter(Boolean).join(',')
        : '';

      return [
        p.name || '',
        p.slug || '',
        l1Name,
        l2Name,
        l3Name,
        p.price !== undefined && p.price !== null ? String(p.price) : '0',
        p.originalPrice !== undefined && p.originalPrice !== null ? String(p.originalPrice) : '',
        p.stock !== undefined && p.stock !== null ? String(p.stock) : '0',
        p.description || '',
        p.badge || '',
        p.isTrending ? 'true' : 'false',
        p.isActive === false ? 'false' : 'true',
        imagesJoined,
        colorsSerialized,
        sizesJoined,
        f1.label,
        f1.enabled,
        f2.label,
        f2.enabled,
        f3.label,
        f3.enabled,
        f4.label,
        f4.enabled,
        slotNums,
        seo.metaTitle || '',
        seo.metaDescription || '',
        seoKeywords,
        seo.canonicalUrl || '',
        seo.noIndex ? 'true' : 'false',
      ];
    });

    const csvContent = '\uFEFF' + [toCsvRow(BULK_CSV_HEADERS), ...csvRows.map(toCsvRow)].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="hype-selected-products-export.csv"');
    return res.status(200).send(csvContent);
  } catch (err) {
    console.error('[EXPORT SELECTED CSV ERROR]:', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Failed to export selected products to CSV.',
    });
  }
});

/**
 * POST /api/admin/products/bulk-upload
 * Bulk import or update products via CSV with optional ZIP image archive
 */
router.post('/products/bulk-upload', handleBulkUploadMulter, async (req, res) => {
  try {
    if (!req.files || !req.files.csvFile || req.files.csvFile.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Please upload a CSV file (csvFile field is required).',
      });
    }

    const csvBuffer = req.files.csvFile[0].buffer;
    let records = [];
    try {
      records = parseCsv(csvBuffer, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        bom: true,
        relax_column_count: true,
      });
    } catch (parseErr) {
      return res.status(400).json({
        success: false,
        error: `Failed to parse CSV file: ${parseErr.message}`,
      });
    }

    if (!records || records.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'The uploaded CSV file contains no data rows.',
      });
    }

    // Process ZIP image archive if provided
    const extractedImageMap = new Map();
    let extractedImagesCount = 0;
    if (req.files.imagesZip && req.files.imagesZip.length > 0) {
      try {
        const zip = new AdmZip(req.files.imagesZip[0].buffer);
        const zipEntries = zip.getEntries();
        for (const entry of zipEntries) {
          if (entry.isDirectory) continue;
          const entryName = entry.entryName.replace(/\\/g, '/');
          if (entryName.includes('__MACOSX') || entryName.startsWith('.')) continue;
          const basename = path.basename(entryName);
          if (!basename || basename.startsWith('.')) continue;
          const ext = path.extname(basename).toLowerCase();
          if (!['.jpg', '.jpeg', '.png', '.webp', '.svg', '.avif'].includes(ext)) continue;

          const cleanBase = basename.replace(/[^a-zA-Z0-9._-]/g, '_');
          const uniqueIndex = Math.round(Math.random() * 1e6);
          const targetFilename = `hype-bulk-${Date.now()}-${uniqueIndex}-${cleanBase}`;
          const targetPath = path.join(uploadDir, targetFilename);
          fs.writeFileSync(targetPath, entry.getData());
          const relativePath = `assets/images/products/${targetFilename}`;
          extractedImageMap.set(basename.toLowerCase(), relativePath);
          extractedImagesCount++;
        }
      } catch (zipErr) {
        console.error('[BULK UPLOAD ZIP ERROR]:', zipErr);
      }
    }

    const rawMode = (req.body.upsertMode || req.query.upsertMode || 'skip').toLowerCase().trim();
    const isUpdateMode = rawMode === 'update' || rawMode === 'update_existing' || rawMode === 'update_existing_by_slug';

    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    let errorCount = 0;
    const rowResults = [];
    const errors = [];
    const autoCreatedCategories = [];
    const autoCreatedIdSet = new Set();

    await Category.ensureHierarchyIndexes();

    function parseBool(val, def = false) {
      if (val === undefined || val === null || val === '') return def;
      const s = String(val).toLowerCase().trim();
      return s === 'true' || s === '1' || s === 'yes' || s === 'y';
    }

    function getCsvField(rec, normalizedAliases) {
      for (const [key, val] of Object.entries(rec)) {
        const normKey = String(key || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        if (normalizedAliases.includes(normKey) && val !== undefined && val !== null) {
          return String(val);
        }
      }
      return '';
    }

    function hasCsvCol(rec, normalizedAliases) {
      return Object.keys(rec).some((key) => {
        const normKey = String(key || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        return normalizedAliases.includes(normKey);
      });
    }

    async function findOrCreateLevelCat(val, parentDoc, level) {
      if (!val) return null;
      const parentId = parentDoc ? parentDoc._id : null;
      const escaped = val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const baseSlug = val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'category';
      const prefixedSlug = parentDoc ? `${parentDoc.slug}-${baseSlug}` : baseSlug;
      let doc = null;

      if (mongoose.Types.ObjectId.isValid(val)) {
        doc = await Category.findById(val);
      }
      if (!doc) {
        doc = await Category.findOne({
          parent: parentId,
          $or: [
            { slug: val.toLowerCase() },
            { slug: prefixedSlug },
            { name: new RegExp(`^${escaped}$`, 'i') },
          ],
        });
      }
      if (!doc && level === 1) {
        doc = await Category.findOne({
          $or: [{ slug: val.toLowerCase() }, { name: new RegExp(`^${escaped}$`, 'i') }],
        });
      }
      if (!doc) {
        let slugCandidate = prefixedSlug;
        const existingSlug = await Category.findOne({ slug: slugCandidate });
        if (existingSlug) {
          slugCandidate = `${slugCandidate}-${Date.now().toString().slice(-4)}`;
        }
        const ancestors = parentDoc ? [...(parentDoc.ancestors || []), parentDoc._id] : [];
        try {
          doc = await Category.create({
            name: val,
            slug: slugCandidate,
            parent: parentId,
            level,
            ancestors,
            cardImage: 'assets/images/logo.png',
            description: parentDoc ? `${val} collection under ${parentDoc.name}` : `${val} collection`,
            isActive: true,
          });
          if (doc && !autoCreatedIdSet.has(doc._id.toString())) {
            autoCreatedIdSet.add(doc._id.toString());
            autoCreatedCategories.push({
              _id: doc._id,
              name: doc.name,
              slug: doc.slug,
              level: doc.level,
              parentName: parentDoc ? parentDoc.name : null,
            });
          }
        } catch (_) {
          doc = await Category.findOne({ parent: parentId, name: new RegExp(`^${escaped}$`, 'i') }) ||
            await Category.findOne({ slug: slugCandidate });
        }
      }
      return doc;
    }

    for (let idx = 0; idx < records.length; idx++) {
      const record = records[idx];
      const rowNum = idx + 1;

      const name = getCsvField(record, ['name', 'title', 'productname']).trim();
      const priceRaw = getCsvField(record, ['price', 'productprice', 'sellingprice']).trim();

      if (!name || priceRaw === '' || isNaN(Number(priceRaw)) || Number(priceRaw) < 0) {
        errorCount++;
        const errItem = {
          rowNumber: rowNum,
          name: name || `Row #${rowNum}`,
          action: 'error',
          message: 'Missing product name or valid price (must be a number >= 0).',
        };
        rowResults.push(errItem);
        errors.push(errItem);
        continue;
      }

      const price = Number(priceRaw);
      const rawOrigPrice = getCsvField(record, ['originalprice', 'mrp', 'compareatprice']).trim();
      const originalPrice = rawOrigPrice !== '' && !isNaN(Number(rawOrigPrice)) ? Number(rawOrigPrice) : null;
      const rawStock = getCsvField(record, ['stock', 'quantity', 'qty']).trim();
      const stock = rawStock !== '' && !isNaN(Number(rawStock)) ? Number(rawStock) : 50;
      const description = record.description ? String(record.description).trim() : '';
      const trendingBool = parseBool(record.isTrending, false);

      let badge = '';
      if (record.badge !== undefined && String(record.badge).trim() !== '') {
        badge = String(record.badge).trim();
        if (badge === '?? Trending' || badge === '🔥 Trending') {
          badge = 'TRENDING';
        }
      } else if (trendingBool) {
        badge = 'TRENDING';
      }

      const isActive = record.isActive !== undefined && record.isActive !== '' ? parseBool(record.isActive, true) : true;

      // Resolve Category Hierarchy (L1 -> L2 -> L3): case-insensitive columns OR "A > B > C" path syntax
      let categoryId = null;
      let subcategoryId = null;
      let subSubcategoryId = null;

      let rawCat = getCsvField(record, ['category', 'productcategory', 'categoryname']).trim();
      let rawSub = getCsvField(record, ['subcategory', 'productsubcategory']).trim();
      let rawSubSub = getCsvField(record, ['subsubcategory', 'productsubsubcategory', 'l3category']).trim();
      const hasSubCol = hasCsvCol(record, ['subcategory', 'productsubcategory']);
      const hasSubSubCol = hasCsvCol(record, ['subsubcategory', 'productsubsubcategory', 'l3category']);

      if (rawCat && rawCat.includes('>') && !rawSub && !rawSubSub) {
        const parts = rawCat.split('>').map((s) => s.trim()).filter(Boolean);
        rawCat = parts[0] || '';
        rawSub = parts[1] || '';
        rawSubSub = parts[2] || '';
      }

      if (rawSubSub && !rawSub) {
        errorCount++;
        const orphanErr = {
          rowNumber: rowNum,
          name,
          slug: record.slug || '',
          action: 'error',
          message: `Orphaned subSubcategory "${rawSubSub}" requires a parent subcategory.`,
        };
        rowResults.push(orphanErr);
        errors.push(orphanErr);
        continue;
      }

      let catDoc = rawCat ? await findOrCreateLevelCat(rawCat, null, 1) : null;
      if (catDoc) {
        categoryId = catDoc._id;
        const subDoc = rawSub ? await findOrCreateLevelCat(rawSub, catDoc, 2) : null;
        if (subDoc) {
          subcategoryId = subDoc._id;
          const subSubDoc = rawSubSub ? await findOrCreateLevelCat(rawSubSub, subDoc, 3) : null;
          if (subSubDoc) subSubcategoryId = subSubDoc._id;
        }
      }
      if (!categoryId) {
        let defaultCat = await Category.findOne({ level: 1, isActive: { $ne: false } }) || await Category.findOne();
        if (!defaultCat) {
          try {
            defaultCat = await Category.create({
              name: 'General',
              slug: 'general',
              parent: null,
              level: 1,
              ancestors: [],
              cardImage: 'assets/images/logo.png',
              description: 'General Collection',
              isActive: true,
            });
          } catch (_) {
            defaultCat = await Category.findOne();
          }
        }
        if (defaultCat) categoryId = defaultCat._id;
      }

      // Resolve Images: flexible split on ;, |, or , and fallback gracefully without error
      let imageList = [];
      let usedPlaceholderImage = false;
      const rawImagesField = record.images || record.Images || record['Product Images'] || '';
      if (rawImagesField && String(rawImagesField).trim()) {
        let rawTokens = [];
        const rawImagesStr = String(rawImagesField).trim();
        if (rawImagesStr.startsWith('[')) {
          try {
            const parsed = JSON.parse(rawImagesStr);
            if (Array.isArray(parsed)) rawTokens = parsed.map(String);
          } catch (_) {}
        }
        if (rawTokens.length === 0) {
          rawTokens = rawImagesStr.split(/[;,|]/).map((s) => s.trim()).filter(Boolean);
        }
        for (const token of rawTokens) {
          const cleanTok = token.trim();
          if (!cleanTok) continue;
          const base = path.basename(cleanTok).toLowerCase();
          if (extractedImageMap.has(base)) {
            imageList.push(extractedImageMap.get(base));
          } else if (
            cleanTok.startsWith('http://') ||
            cleanTok.startsWith('https://') ||
            cleanTok.startsWith('assets/') ||
            cleanTok.startsWith('/assets/') ||
            cleanTok.startsWith('uploads/') ||
            cleanTok.startsWith('/uploads/') ||
            cleanTok.startsWith('/hype/')
          ) {
            let normalizedTok = cleanTok.replace(/^\/+/, '');
            if (normalizedTok.startsWith('hype/')) {
              normalizedTok = normalizedTok.slice('hype/'.length);
            }
            imageList.push(normalizedTok);
          } else if (fs.existsSync(path.join(uploadDir, cleanTok))) {
            imageList.push(`assets/images/products/${cleanTok}`);
          } else {
            imageList.push(`assets/images/products/${cleanTok}`);
          }
        }
      }
      if (imageList.length === 0) {
        imageList = ['assets/images/logo.png'];
        usedPlaceholderImage = true;
      }
      imageList = imageList.slice(0, 12);

      // Color Variants: support JSON or Name:#Hex; Name2:#Hex2, graceful fallback
      let colorVariants = [];
      const rawColors = record.colorVariants || record.ColorVariants || record.colors || record.Colors || '';
      if (rawColors && String(rawColors).trim()) {
        const cvRaw = String(rawColors).trim();
        if (cvRaw.startsWith('[')) {
          try {
            const parsed = JSON.parse(cvRaw);
            if (Array.isArray(parsed)) {
              colorVariants = parsed
                .filter((c) => c && typeof c === 'object')
                .map((c) => ({
                  name: String(c.name || c.color || 'Color').trim(),
                  hex: String(c.hex || '#111111').trim() || '#111111',
                }));
            }
          } catch (_) {}
        }
        if (colorVariants.length === 0 && cvRaw) {
          const items = cvRaw.split(/[;|]/).flatMap((s) => s.split(',')).map((s) => s.trim()).filter(Boolean);
          colorVariants = items.map((item) => {
            if (item.includes(':')) {
              const parts = item.split(':');
              const cName = parts[0] ? parts[0].trim() : 'Color';
              const cHex = parts[1] ? parts[1].trim() : '#111111';
              return { name: cName, hex: cHex.startsWith('#') ? cHex : `#${cHex}` };
            }
            return { name: item.trim(), hex: '#111111' };
          });
        }
      }

      // Size Variants & Optional Per-Size Pricing/MRP/Stock ("UK8:12500|UK9:13000:14999:8" OR plain "S,M,L,XL")
      let sizeVariants = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
      let sizePricing = [];
      const rawSizes = getCsvField(record, ['sizevariants', 'sizes']).trim();
      let hasExplicitSizes = false;
      let parsedSizesResult = null;
      if (rawSizes) {
        hasExplicitSizes = true;
        parsedSizesResult = parseSizesAndPricingInput(rawSizes);
        if (parsedSizesResult.sizeVariants.length > 0) {
          sizeVariants = parsedSizesResult.sizeVariants;
        }
        sizePricing = parsedSizesResult.sizePricing || [];
      }

      // 4 Feature Badges with graceful fallbacks
      const features = [
        {
          enabled: record.feature1_enabled !== undefined && record.feature1_enabled !== '' ? parseBool(record.feature1_enabled, true) : true,
          label: (record.feature1_label || 'Premium Cotton').trim() || 'Premium Cotton',
          icon: 'cotton',
        },
        {
          enabled: record.feature2_enabled !== undefined && record.feature2_enabled !== '' ? parseBool(record.feature2_enabled, true) : true,
          label: (record.feature2_label || 'Oversized Fit').trim() || 'Oversized Fit',
          icon: 'fit',
        },
        {
          enabled: record.feature3_enabled !== undefined && record.feature3_enabled !== '' ? parseBool(record.feature3_enabled, true) : true,
          label: (record.feature3_label || 'Easy Wash').trim() || 'Easy Wash',
          icon: 'wash',
        },
        {
          enabled: record.feature4_enabled !== undefined && record.feature4_enabled !== '' ? parseBool(record.feature4_enabled, true) : true,
          label: (record.feature4_label || 'Pure Comfort').trim() || 'Pure Comfort',
          icon: 'comfort',
        },
      ];

      // SEO Metadata with safe fallback strings
      const seoMetaTitle = (record.seo_metaTitle || name).trim();
      const seoMetaDesc = (record.seo_metaDescription || (description ? description.slice(0, 160) : `${name} - Premium Streetwear by HYPE`)).trim();
      let seoKeywords = [];
      if (record.seo_keywords && String(record.seo_keywords).trim()) {
        seoKeywords = String(record.seo_keywords).split(/[,;|]/).map((k) => k.trim()).filter(Boolean);
      }
      const seoCanonicalUrl = (record.seo_canonicalUrl || '').trim();
      const seoNoIndex = parseBool(record.seo_noIndex, false);
      const seoOgImage = imageList[0] || 'assets/images/logo.png';

      const seoPayload = {
        metaTitle: seoMetaTitle,
        metaDescription: seoMetaDesc,
        keywords: seoKeywords,
        ogImage: seoOgImage,
        canonicalUrl: seoCanonicalUrl,
        noIndex: seoNoIndex,
      };

      // Check for existing product by slug or name
      let existing = null;
      if (record.slug && record.slug.trim()) {
        existing = await Product.findOne({ slug: record.slug.trim().toLowerCase() });
      }
      if (!existing && name) {
        existing = await Product.findOne({ name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
      }

      if (existing) {
        if (!isUpdateMode) {
          skippedCount++;
          rowResults.push({
            rowNumber: rowNum,
            name,
            slug: existing.slug,
            action: 'skipped',
            message: `Product already exists with slug "${existing.slug}" (Skipped).`,
            productId: existing._id,
          });
          continue;
        }

        // Update mode
        existing.name = name;
        if (categoryId) existing.category = categoryId;
        if (hasSubCol || subcategoryId) existing.subcategory = subcategoryId || null;
        if (hasSubSubCol || subSubcategoryId) existing.subSubcategory = subSubcategoryId || null;
        existing.price = price;
        existing.originalPrice = originalPrice;
        existing.stock = stock;
        existing.description = description;
        existing.badge = badge;
        existing.isTrending = trendingBool;
        existing.isActive = isActive;

        const isPlaceholderOnly =
          usedPlaceholderImage ||
          (imageList.length === 1 &&
            (imageList[0] === 'assets/images/logo.png' || imageList[0] === 'assets/images/products/1.png'));
        const hasExistingImages = Array.isArray(existing.images) && existing.images.length > 0;

        if (imageList.length > 0 && !(isPlaceholderOnly && hasExistingImages)) {
          existing.images = imageList;
        }

        if (colorVariants.length > 0) existing.colorVariants = colorVariants;
        if (hasExplicitSizes && sizeVariants.length > 0) {
          existing.sizeVariants = sizeVariants;
          existing.sizePricing = sizePricing;
        }

        const hasAnyFeatureLabel =
          Boolean((record.feature1_label || '').trim()) ||
          Boolean((record.feature2_label || '').trim()) ||
          Boolean((record.feature3_label || '').trim()) ||
          Boolean((record.feature4_label || '').trim());
        if (hasAnyFeatureLabel || !Array.isArray(existing.features) || existing.features.length === 0) {
          existing.features = features;
        }

        const preservedOgImage =
          Array.isArray(existing.images) && existing.images.length > 0
            ? existing.images[0]
            : (existing.seo && existing.seo.ogImage) || seoPayload.ogImage;
        existing.seo = {
          ...seoPayload,
          ogImage: isPlaceholderOnly && hasExistingImages ? preservedOgImage : seoPayload.ogImage,
        };

        await existing.save();

        if (record.homepageSections) {
          try {
            const rawSec = String(record.homepageSections).split(/[,;|]/).map((s) => Number(s.trim())).filter((s) => [1, 2, 3, 4].includes(s));
            for (const s of rawSec) {
              await HomepageSection.findOneAndUpdate(
                { slotNumber: s },
                { $addToSet: { productIds: existing._id } },
                { upsert: true }
              );
            }
          } catch (secErr) {
            console.error('[BULK UPLOAD HOMEPAGE SEC SYNC ERROR]:', secErr);
          }
        }

        updatedCount++;
        rowResults.push({
          rowNumber: rowNum,
          name,
          slug: existing.slug,
          action: 'updated',
          message: `Product "${existing.name}" updated successfully.`,
          productId: existing._id,
        });
      } else {
        // Create new product
        const finalSlug = record.slug && record.slug.trim()
          ? await generateUniqueSlug(record.slug.trim())
          : await generateUniqueSlug(name);

        const newProd = new Product({
          name,
          slug: finalSlug,
          category: categoryId,
          subcategory: subcategoryId || null,
          subSubcategory: subSubcategoryId || null,
          price,
          originalPrice,
          stock,
          badge,
          isTrending: trendingBool,
          description,
          images: imageList,
          colorVariants,
          sizeVariants,
          sizePricing,
          features,
          seo: seoPayload,
          isActive,
        });

        await newProd.save();

        if (record.homepageSections) {
          try {
            const rawSec = String(record.homepageSections).split(/[,;|]/).map((s) => Number(s.trim())).filter((s) => [1, 2, 3, 4].includes(s));
            for (const s of rawSec) {
              await HomepageSection.findOneAndUpdate(
                { slotNumber: s },
                { $addToSet: { productIds: newProd._id } },
                { upsert: true }
              );
            }
          } catch (secErr) {
            console.error('[BULK UPLOAD HOMEPAGE SEC SYNC ERROR]:', secErr);
          }
        }

        importedCount++;
        rowResults.push({
          rowNumber: rowNum,
          name,
          slug: finalSlug,
          action: 'imported',
          message: usedPlaceholderImage
            ? `Product "${name}" imported successfully (with default placeholder image).`
            : `Product "${name}" imported successfully.`,
          productId: newProd._id,
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: `Bulk import completed: ${importedCount} imported, ${updatedCount} updated, ${skippedCount} skipped, ${errorCount} errors.${autoCreatedCategories.length ? ` Auto-created ${autoCreatedCategories.length} categories.` : ''}`,
      created: importedCount,
      updated: updatedCount,
      importedCount,
      updatedCount,
      skippedCount,
      errorCount,
      totalRows: records.length,
      extractedImagesCount,
      autoCreatedCategories,
      errors,
      rowResults,
    });
  } catch (error) {
    console.error('[ADMIN BULK UPLOAD ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to process bulk upload.',
    });
  }
});

/**
 * POST /api/admin/products
 * Create a new product with multipart file upload support & auto-slug generation
 */
router.post('/products', handleProductUpload, async (req, res) => {
  try {
    let {
      name,
      slug,
      category,
      subcategory,
      subSubcategory,
      price,
      originalPrice,
      stock,
      badge,
      description,
      isTrending,
      existingImages,
      images,
      colorVariants,
      sizeVariants,
      sizePricing,
      features,
      isActive,
    } = req.body;

    if (!name || price === undefined) {
      return res.status(400).json({
        success: false,
        error: 'Product name and price are required.',
      });
    }

    // Parse JSON strings if sent via multipart/form-data
    if (typeof colorVariants === 'string') {
      try { colorVariants = JSON.parse(colorVariants); } catch (_) { colorVariants = []; }
    }
    if (typeof sizeVariants === 'string') {
      try { sizeVariants = JSON.parse(sizeVariants); } catch (_) { sizeVariants = []; }
    }
    if (typeof sizePricing === 'string') {
      try { sizePricing = JSON.parse(sizePricing); } catch (_) { sizePricing = []; }
    }
    if (typeof features === 'string') {
      try { features = JSON.parse(features); } catch (_) { features = []; }
    }
    const cleanSizeVariants = Array.isArray(sizeVariants) ? sizeVariants : ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
    const allowedSizeSet = new Set(cleanSizeVariants.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean));
    const cleanSizePricing = normalizeSizePricingArray(sizePricing).filter(
      (entry) => allowedSizeSet.size === 0 || allowedSizeSet.has(entry.size.toLowerCase())
    );

    // Parse existingImages if sent
    let imageList = [];
    if (existingImages) {
      if (typeof existingImages === 'string') {
        try {
          const parsed = JSON.parse(existingImages);
          imageList = Array.isArray(parsed) ? parsed : [parsed];
        } catch (_) {
          imageList = [existingImages];
        }
      } else if (Array.isArray(existingImages)) {
        imageList = existingImages;
      }
    } else if (images) {
      if (typeof images === 'string') {
        try {
          const parsed = JSON.parse(images);
          imageList = Array.isArray(parsed) ? parsed : [parsed];
        } catch (_) {
          imageList = [images];
        }
      } else if (Array.isArray(images)) {
        imageList = images;
      }
    }

    // Add newly uploaded file paths from multer
    if (req.files && req.files.length > 0) {
      const uploadedPaths = req.files.map((f) => `assets/images/products/${f.filename}`);
      imageList = [...imageList, ...uploadedPaths];
    }

    // Fallback default image
    if (imageList.length === 0) {
      imageList = ['assets/images/logo.png'];
    }

    // Limit to 4 images
    imageList = imageList.slice(0, 4);

    // Resolve Category Hierarchy (Category -> Subcategory -> Sub-Subcategory)
    const resolvedChain = await resolveProductCategoryChain(Category, {
      category,
      subcategory,
      subSubcategory,
    });
    const categoryId = resolvedChain.category;
    const subcategoryId = resolvedChain.subcategory;
    const subSubcategoryId = resolvedChain.subSubcategory;

    if (!categoryId) {
      return res.status(400).json({
        success: false,
        error: 'Please create at least one category before adding products.',
      });
    }

    // Generate unique slug
    const finalSlug = slug ? await generateUniqueSlug(slug) : await generateUniqueSlug(name);

    // Determine trending status
    const trendingBool = isTrending === 'true' || isTrending === true;
    const finalBadge = badge ? badge.trim() : (trendingBool ? 'TRENDING' : '');

    // Default features if not provided or empty
    const defaultFeatures = [
      { enabled: true, label: 'Premium Cotton', icon: 'cotton' },
      { enabled: true, label: 'Oversized Fit', icon: 'fit' },
      { enabled: true, label: 'Easy Wash', icon: 'wash' },
      { enabled: true, label: 'Pure Comfort', icon: 'comfort' },
    ];
    const finalFeatures = Array.isArray(features) && features.length > 0 ? features : defaultFeatures;

    const isActiveVal = isActive !== undefined ? (isActive !== 'false' && isActive !== false) : true;
    const newProduct = new Product({
      name: name.trim(),
      slug: finalSlug,
      category: categoryId,
      subcategory: subcategoryId || null,
      subSubcategory: subSubcategoryId || null,
      price: Number(price),
      originalPrice: originalPrice ? Number(originalPrice) : null,
      stock: stock !== undefined ? Number(stock) : 50,
      badge: finalBadge,
      isTrending: trendingBool,
      description: description ? description.trim() : '',
      images: imageList,
      colorVariants: Array.isArray(colorVariants) ? colorVariants : [],
      sizeVariants: cleanSizeVariants,
      sizePricing: cleanSizePricing,
      features: finalFeatures,
      seo: parseSeoPayload(req.body, name.trim(), description ? description.trim() : '', imageList[0] || ''),
      status: req.body.status || 'active',
      isActive: isActiveVal,
    });

    await newProduct.save();

    // Sync homepage product sections if toggled
    if (req.body.homepageSectionSlots !== undefined) {
      try {
        const raw = typeof req.body.homepageSectionSlots === 'string'
          ? JSON.parse(req.body.homepageSectionSlots)
          : req.body.homepageSectionSlots;
        if (Array.isArray(raw)) {
          const slots = raw.map(Number).filter((s) => [1, 2, 3, 4].includes(s));
          for (const s of slots) {
            await HomepageSection.findOneAndUpdate(
              { slotNumber: s },
              { $addToSet: { productIds: newProduct._id } },
              { upsert: true }
            );
          }
        }
      } catch (secErr) {
        console.error('[ADMIN CREATE PRODUCT SEC SYNC ERROR]:', secErr);
      }
    }

    const populated = await Product.findById(newProduct._id)
      .populate('category', 'name slug level parent')
      .populate('subcategory', 'name slug level parent')
      .populate('subSubcategory', 'name slug level parent');

    return res.status(201).json({
      success: true,
      message: `Product "${populated.name}" created successfully.`,
      product: populated,
    });
  } catch (error) {
    console.error('[ADMIN CREATE PRODUCT ERROR]:', error);
    const errMsg = error.message || 'Failed to create product.';
    return res.status(500).json({
      success: false,
      message: errMsg,
      error: errMsg,
    });
  }
});

/**
 * PUT /api/admin/products/:id
 * Update product with image upload and multipart support
 */
router.put('/products/:id', handleProductUpload, async (req, res) => {
  try {
    const { id } = req.params;
    const product = await Product.findById(id);
    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found.',
      });
    }

    const updateData = { ...req.body };

    // Parse JSON strings
    if (typeof updateData.colorVariants === 'string') {
      try { updateData.colorVariants = JSON.parse(updateData.colorVariants); } catch (_) { }
    }
    if (typeof updateData.sizeVariants === 'string') {
      try { updateData.sizeVariants = JSON.parse(updateData.sizeVariants); } catch (_) { }
    }
    if (typeof updateData.sizePricing === 'string') {
      try { updateData.sizePricing = JSON.parse(updateData.sizePricing); } catch (_) { updateData.sizePricing = []; }
    }
    if (updateData.sizePricing !== undefined) {
      const targetSizes = Array.isArray(updateData.sizeVariants) ? updateData.sizeVariants : (product.sizeVariants || []);
      const allowedSet = new Set(targetSizes.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean));
      updateData.sizePricing = normalizeSizePricingArray(updateData.sizePricing).filter(
        (entry) => allowedSet.size === 0 || allowedSet.has(entry.size.toLowerCase())
      );
    }
    if (typeof updateData.features === 'string') {
      try { updateData.features = JSON.parse(updateData.features); } catch (_) { }
    }

    // Handle images
    let existingImages = [];
    if (updateData.existingImages || updateData.images) {
      const raw = updateData.existingImages || updateData.images;
      if (typeof raw === 'string') {
        try {
          const parsed = JSON.parse(raw);
          existingImages = Array.isArray(parsed) ? parsed : [parsed];
        } catch (_) {
          existingImages = [raw];
        }
      } else if (Array.isArray(raw)) {
        existingImages = raw;
      }
    } else {
      existingImages = product.images || [];
    }

    const cleanedExisting = existingImages.filter(
      (img) => img && img !== 'assets/images/logo.png' && img !== '../assets/images/logo.png'
    );

    if (req.files && req.files.length > 0) {
      const uploadedPaths = req.files.map((f) => `assets/images/products/${f.filename}`);
      updateData.images = [...cleanedExisting, ...uploadedPaths].slice(0, 4);
    } else if (cleanedExisting.length > 0) {
      updateData.images = cleanedExisting.slice(0, 4);
    } else if (updateData.existingImages !== undefined || updateData.images !== undefined) {
      updateData.images = ['assets/images/logo.png'];
    }

    // Trending flag
    if (updateData.isTrending !== undefined) {
      updateData.isTrending = updateData.isTrending === 'true' || updateData.isTrending === true;
      if (updateData.isTrending && !updateData.badge) {
        updateData.badge = 'TRENDING';
      } else if (!updateData.isTrending && (updateData.badge === 'TRENDING' || updateData.badge === '🔥 Trending' || updateData.badge === '?? Trending')) {
        updateData.badge = '';
      }
    }

    // Number coercions
    if (updateData.price !== undefined) updateData.price = Number(updateData.price);
    if (updateData.originalPrice !== undefined) {
      updateData.originalPrice = updateData.originalPrice ? Number(updateData.originalPrice) : null;
    }
    if (updateData.stock !== undefined) updateData.stock = Number(updateData.stock);

    // Resolve Category Hierarchy if provided (Category -> Subcategory -> Sub-Subcategory)
    if (
      updateData.category !== undefined ||
      updateData.subcategory !== undefined ||
      updateData.subSubcategory !== undefined
    ) {
      const targetCat = updateData.category !== undefined ? updateData.category : product.category;
      const targetSub =
        updateData.subcategory === '' || updateData.subcategory === null || updateData.subcategory === 'null'
          ? null
          : (updateData.subcategory !== undefined ? updateData.subcategory : product.subcategory);
      const targetSubSub =
        updateData.subSubcategory === '' || updateData.subSubcategory === null || updateData.subSubcategory === 'null'
          ? null
          : (updateData.subSubcategory !== undefined ? updateData.subSubcategory : product.subSubcategory);

      const resolvedChain = await resolveProductCategoryChain(Category, {
        category: targetCat,
        subcategory: targetSub,
        subSubcategory: targetSubSub,
      });
      if (resolvedChain.category) {
        updateData.category = resolvedChain.category;
      } else {
        delete updateData.category;
      }
      updateData.subcategory = resolvedChain.subcategory || null;
      updateData.subSubcategory = resolvedChain.subSubcategory || null;
    }

    // Handle slug update if explicitly passed, or if name changed and product has no slug
    if (updateData.slug) {
      updateData.slug = await generateUniqueSlug(updateData.slug, id);
    } else if (updateData.name && !product.slug) {
      updateData.slug = await generateUniqueSlug(updateData.name, id);
    }

    // Handle SEO update if provided
    if (
      req.body.seo !== undefined ||
      req.body['seo.metaTitle'] !== undefined ||
      req.body['seo[metaTitle]'] !== undefined ||
      req.body.metaTitle !== undefined ||
      req.body['seo.metaDescription'] !== undefined ||
      req.body['seo.keywords'] !== undefined ||
      req.body['seo.noIndex'] !== undefined ||
      req.body['seo.canonicalUrl'] !== undefined
    ) {
      updateData.seo = parseSeoPayload(
        req.body,
        updateData.name || product.name,
        updateData.description || product.description,
        (updateData.images && updateData.images[0]) || (product.images && product.images[0]) || ''
      );
    }

    const sectionSlotsRaw = updateData.homepageSectionSlots;
    delete updateData.existingImages;
    delete updateData.homepageSectionSlots;
    Object.assign(product, updateData);
    await product.save();

    // Sync homepage product sections if provided
    if (sectionSlotsRaw !== undefined) {
      try {
        const raw = typeof sectionSlotsRaw === 'string'
          ? JSON.parse(sectionSlotsRaw)
          : sectionSlotsRaw;
        if (Array.isArray(raw)) {
          const slots = raw.map(Number).filter((s) => [1, 2, 3, 4].includes(s));
          for (const s of [1, 2, 3, 4]) {
            if (slots.includes(s)) {
              await HomepageSection.findOneAndUpdate(
                { slotNumber: s },
                { $addToSet: { productIds: product._id } },
                { upsert: true }
              );
            } else {
              await HomepageSection.findOneAndUpdate(
                { slotNumber: s },
                { $pull: { productIds: product._id } }
              );
            }
          }
        }
      } catch (secErr) {
        console.error('[ADMIN UPDATE PRODUCT SEC SYNC ERROR]:', secErr);
      }
    }

    const updated = await Product.findById(id)
      .populate('category', 'name slug level parent')
      .populate('subcategory', 'name slug level parent')
      .populate('subSubcategory', 'name slug level parent');
    return res.status(200).json({
      success: true,
      message: `Product "${updated.name}" updated successfully.`,
      product: updated,
    });
  } catch (error) {
    console.error('[ADMIN UPDATE PRODUCT ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to update product.',
    });
  }
});

/**
 * DELETE /api/admin/products/:id
 * Delete product by ID
 */
router.delete('/products/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Product.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        error: 'Product not found.',
      });
    }

    // Clean up product reference from all homepage sections
    await HomepageSection.updateMany({}, { $pull: { productIds: id } });

    return res.status(200).json({
      success: true,
      message: `Product "${deleted.name}" deleted successfully.`,
      deletedId: id,
    });
  } catch (error) {
    console.error('[ADMIN DELETE PRODUCT ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to delete product.',
    });
  }
});

/**
 * GET /api/admin/products/search?q=<query>&limit=20
 * Fast lightweight product search for manual product picker in Homepage Sections & Layout Builder.
 * MUST be defined before GET /products/:id
 */
router.get('/products/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 40);
    const filter = { isActive: { $ne: false } };

    if (q) {
      const safe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: safe, $options: 'i' } },
        { slug: { $regex: safe, $options: 'i' } },
      ];
    }

    const docs = await Product.find(filter, 'name slug price originalPrice images badge category')
      .populate('category', 'name slug')
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    const products = docs.map((p) => ({
      _id: String(p._id),
      name: p.name,
      slug: p.slug,
      price: Number(p.price || 0),
      sellingPrice: Number(p.price || 0),
      originalPrice: p.originalPrice ? Number(p.originalPrice) : null,
      image: Array.isArray(p.images) && p.images[0] ? p.images[0] : '',
      images: Array.isArray(p.images) ? p.images : [],
      badge: p.badge || '',
      categoryName: p.category && p.category.name ? p.category.name : '',
    }));

    return res.json({ success: true, count: products.length, products });
  } catch (error) {
    console.error('[ADMIN PRODUCT SEARCH ERROR]:', error);
    return res.status(500).json({ success: false, error: 'Failed to search products.' });
  }
});

/**
 * GET /api/admin/products/:id
 * Retrieve a single product by ID
 */
router.get('/products/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const product = await Product.findById(id)
      .populate('category', 'name slug level parent isFeatured image')
      .populate('subcategory', 'name slug level parent')
      .populate('subSubcategory', 'name slug level parent');
    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found.',
      });
    }
    return res.status(200).json({
      success: true,
      product,
    });
  } catch (error) {
    console.error('[ADMIN GET SINGLE PRODUCT ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve product.',
    });
  }
});

/**
 * PATCH /api/admin/products/:id/toggle-active
 * Toggle product isActive status
 */
router.patch('/products/:id/toggle-active', async (req, res) => {
  try {
    const { id } = req.params;
    const product = await Product.findById(id);
    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found.',
      });
    }

    if (req.body && req.body.isActive !== undefined) {
      product.isActive = Boolean(req.body.isActive);
    } else {
      product.isActive = !product.isActive;
    }

    await product.save();
    return res.status(200).json({
      success: true,
      message: `Product "${product.name}" is now ${product.isActive ? 'Active' : 'Hidden'}.`,
      isActive: product.isActive,
      isVisible: product.isVisible,
      product,
    });
  } catch (error) {
    console.error('[ADMIN TOGGLE ACTIVE PRODUCT ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to toggle product status.',
    });
  }
});

/**
 * PATCH /api/admin/products/:id/stock
 * Updates product stock quantity directly in MongoDB
 */
router.patch('/products/:id/stock', async (req, res) => {
  try {
    const { id } = req.params;
    const { stock } = req.body;
    if (stock === undefined || isNaN(Number(stock))) {
      return res.status(400).json({
        success: false,
        error: 'A valid numeric stock quantity is required.',
      });
    }

    const product = await Product.findById(id).populate('category', 'name slug');
    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found.',
      });
    }

    product.stock = Math.max(0, parseInt(stock, 10) || 0);
    await product.save();

    return res.status(200).json({
      success: true,
      message: `Stock for "${product.name}" updated to ${product.stock}.`,
      product,
    });
  } catch (error) {
    console.error('[ADMIN UPDATE PRODUCT STOCK ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to update product stock.',
    });
  }
});

/**
 * PATCH /api/admin/products/:id/visibility
 * Toggles or sets product visibility (isActive / isVisible)
 */
router.patch('/products/:id/visibility', async (req, res) => {
  try {
    const { id } = req.params;
    const product = await Product.findById(id).populate('category', 'name slug');
    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found.',
      });
    }

    let nextState;
    if (req.body && req.body.isVisible !== undefined) {
      nextState = Boolean(req.body.isVisible);
    } else if (req.body && req.body.isActive !== undefined) {
      nextState = Boolean(req.body.isActive);
    } else {
      nextState = !(product.isActive !== false && product.isVisible !== false);
    }

    product.isActive = nextState;
    product.isVisible = nextState;
    await product.save();

    return res.status(200).json({
      success: true,
      message: `Product "${product.name}" is now ${nextState ? 'Visible' : 'Hidden'} on storefront.`,
      isActive: nextState,
      isVisible: nextState,
      product,
    });
  } catch (error) {
    console.error('[ADMIN TOGGLE PRODUCT VISIBILITY ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to toggle product visibility.',
    });
  }
});

/**
 * GET /api/admin/inventory
 * Retrieves inventory SKUs with live KPI counts, status filters, and search
 */
router.get('/inventory', async (req, res) => {
  try {
    const { status, search } = req.query;

    // 1. Calculate live KPI metrics across all products in MongoDB
    const allProducts = await Product.find().lean();
    const totalSKUs = allProducts.length;

    let optimalCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let hiddenCount = 0;
    let outOfStockOrHiddenCount = 0;

    allProducts.forEach((p) => {
      const stock = Number(p.stock) || 0;
      const isVisible = p.isActive !== false && p.isVisible !== false;

      if (!isVisible) {
        hiddenCount++;
        outOfStockOrHiddenCount++;
      } else if (stock === 0) {
        outOfStockCount++;
        outOfStockOrHiddenCount++;
      } else if (stock <= 10) {
        lowStockCount++;
      } else {
        optimalCount++;
      }
    });

    const kpis = {
      totalSKUs,
      optimalCount,
      lowStockCount,
      outOfStockCount,
      hiddenCount,
      outOfStockOrHiddenCount,
      actionRequiredCount: lowStockCount + outOfStockOrHiddenCount,
    };

    // 2. Build filtered query
    const filter = {};
    const normStatus = (status || 'all').toLowerCase().trim();

    if (normStatus === 'optimal') {
      filter.stock = { $gt: 10 };
      filter.isActive = { $ne: false };
      filter.isVisible = { $ne: false };
    } else if (normStatus === 'low-stock' || normStatus === 'low') {
      filter.stock = { $gte: 1, $lte: 10 };
      filter.isActive = { $ne: false };
      filter.isVisible = { $ne: false };
    } else if (normStatus === 'out-of-stock' || normStatus === 'out') {
      filter.stock = 0;
      filter.isActive = { $ne: false };
      filter.isVisible = { $ne: false };
    } else if (normStatus === 'hidden') {
      filter.$or = [{ isActive: false }, { isVisible: false }];
    }

    // 3. Search query
    if (search && search.trim()) {
      const q = search.trim();
      const regex = new RegExp(q, 'i');

      // Check matching categories
      const matchingCats = await Category.find({ name: regex }).select('_id');
      const catIds = matchingCats.map((c) => c._id);

      const searchConditions = [
        { name: regex },
        { slug: regex },
        { badge: regex },
      ];
      if (catIds.length > 0) {
        searchConditions.push({ category: { $in: catIds } });
      }

      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchConditions }];
        delete filter.$or;
      } else {
        filter.$or = searchConditions;
      }
    }

    const products = await Product.find(filter)
      .populate('category', 'name slug')
      .sort({ stock: 1, updatedAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: products.length,
      kpis,
      products,
    });
  } catch (error) {
    console.error('[ADMIN INVENTORY GET ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve inventory data.',
    });
  }
});

/**
 * POST /api/admin/products/bulk-toggle
 * Bulk set isActive status for multiple products
 */
router.post('/products/bulk-toggle', async (req, res) => {
  try {
    const { ids, isActive } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, error: 'Product IDs array required.' });
    }
    const targetState = Boolean(isActive);
    await Product.updateMany({ _id: { $in: ids } }, { $set: { isActive: targetState } });
    return res.status(200).json({
      success: true,
      message: `Updated status to ${targetState ? 'Active' : 'Hidden'} for ${ids.length} products.`,
      count: ids.length,
      isActive: targetState,
    });
  } catch (error) {
    console.error('[ADMIN BULK TOGGLE PRODUCTS ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to perform bulk toggle.',
    });
  }
});

/**
 * POST /api/admin/products/bulk-delete
 * Bulk delete multiple products
 */
router.post('/products/bulk-delete', async (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, error: 'Product IDs array required.' });
    }
    await Product.deleteMany({ _id: { $in: ids } });
    await HomepageSection.updateMany({}, { $pull: { productIds: { $in: ids } } });
    return res.status(200).json({
      success: true,
      message: `Successfully deleted ${ids.length} products.`,
      count: ids.length,
    });
  } catch (error) {
    console.error('[ADMIN BULK DELETE PRODUCTS ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to perform bulk delete.',
    });
  }
});

// ==========================================================================
// 3. CATEGORIES MANAGEMENT
// ==========================================================================

/**
 * GET /api/admin/categories
 * List all categories in hierarchy with direct + rolled-up product counts and nested tree
 */
router.get('/categories', async (req, res) => {
  try {
    await Category.ensureHierarchyIndexes();
    const categories = await Category.find()
      .sort({ level: 1, displayOrder: 1, showInDesktopNav: -1, desktopNavOrder: 1, name: 1 })
      .lean();

    // Count unique products per category across category, subcategory, and subSubcategory fields
    const allProdRefs = await Product.find({}, 'category subcategory subSubcategory').lean();
    const directSetMap = new Map();
    const addProdRef = (catId, prodId) => {
      if (!catId) return;
      const cid = idToStr(catId);
      if (!directSetMap.has(cid)) directSetMap.set(cid, new Set());
      directSetMap.get(cid).add(idToStr(prodId));
    };

    allProdRefs.forEach((p) => {
      addProdRef(p.category, p._id);
      addProdRef(p.subcategory, p._id);
      addProdRef(p.subSubcategory, p._id);
    });

    const childCountMap = {};
    categories.forEach((c) => {
      const pid = idToStr(c.parent);
      if (pid) {
        childCountMap[pid] = (childCountMap[pid] || 0) + 1;
      }
    });

    const result = categories.map((c) => {
      const cid = idToStr(c._id);
      const descendantIds = collectDescendantIds(c, categories).map(idToStr);
      const rolledUpSet = new Set();
      descendantIds.forEach((dId) => {
        const set = directSetMap.get(dId);
        if (set) set.forEach((pid) => rolledUpSet.add(pid));
      });
      const directCount = directSetMap.get(cid) ? directSetMap.get(cid).size : 0;

      return {
        _id: c._id,
        name: c.name,
        slug: c.slug,
        description: c.description || '',
        parent: c.parent || null,
        level: c.level || (c.parent ? 2 : 1),
        ancestors: Array.isArray(c.ancestors) ? c.ancestors : [],
        displayOrder: Number.isFinite(Number(c.displayOrder)) ? Number(c.displayOrder) : 0,
        showInDesktopNav: Boolean(c.showInDesktopNav) && (c.level === 1 || !c.parent),
        desktopNavOrder: c.desktopNavOrder !== undefined ? c.desktopNavOrder : 99,
        showInAllCategories: c.showInAllCategories !== false,
        allCategoriesOrder: Number.isFinite(Number(c.allCategoriesOrder)) ? Number(c.allCategoriesOrder) : 999,
        isActive: c.isActive !== false,
        productCount: directCount,
        totalProductCount: rolledUpSet.size,
        childCount: childCountMap[cid] || 0,
        heroDesktopImage: c.heroDesktopImage || '',
        heroMobileImage: c.heroMobileImage || '',
        cardImage: c.cardImage || '',
        createdAt: c.createdAt,
      };
    });

    const tree = buildCategoryTree(result);

    return res.status(200).json({
      success: true,
      count: result.length,
      categories: result,
      tree,
      desktopNavCount: result.filter((c) => c.showInDesktopNav).length,
    });
  } catch (error) {
    console.error('[ADMIN GET CATEGORIES ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve categories.',
    });
  }
});

/**
 * PUT /api/admin/categories/desktop-nav
 * Configures the ordered 6 Level-1 desktop header navbar categories
 * MUST be defined before /categories/:id
 */
router.put('/categories/desktop-nav', async (req, res) => {
  try {
    const { categoryIds } = req.body;

    if (!Array.isArray(categoryIds)) {
      return res.status(400).json({
        success: false,
        error: 'categoryIds must be an array of category IDs.',
      });
    }

    if (categoryIds.length > 6) {
      return res.status(400).json({
        success: false,
        error: 'Maximum 6 categories can be selected for the desktop navbar.',
      });
    }

    // 1. Reset all categories showInDesktopNav to false
    await Category.updateMany({}, { $set: { showInDesktopNav: false, desktopNavOrder: 99 } });

    // 2. Set up to 6 selected Level-1 categories with order 1..N
    for (let i = 0; i < categoryIds.length; i++) {
      const catId = categoryIds[i];
      if (catId && mongoose.Types.ObjectId.isValid(catId)) {
        await Category.findOneAndUpdate(
          { _id: catId, $or: [{ level: 1 }, { parent: null }] },
          { showInDesktopNav: true, desktopNavOrder: i + 1 }
        );
      }
    }

    // Fetch updated categories
    const updated = await Category.find({ showInDesktopNav: true }).sort({ desktopNavOrder: 1 });

    return res.status(200).json({
      success: true,
      message: `Desktop navbar updated with ${updated.length} categories.`,
      desktopNav: updated,
    });
  } catch (error) {
    console.error('[ADMIN DESKTOP NAV UPDATE ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to update desktop navbar configuration.',
    });
  }
});

/**
 * PUT /api/admin/categories/all-categories-menu
 * Configures visibility and exact ordering for Level-1 categories inside the storefront "All Categories" dropdown.
 * Independent from the 6 Desktop Header Navbar slots. MUST be defined before /categories/:id
 */
router.put('/categories/all-categories-menu', async (req, res) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items)) {
      return res.status(400).json({
        success: false,
        error: 'items must be an array of { categoryId, showInAllCategories, allCategoriesOrder }.',
      });
    }

    for (let i = 0; i < items.length; i++) {
      const item = items[i] || {};
      const catId = item.categoryId || item._id || item.id;
      if (!catId || !mongoose.Types.ObjectId.isValid(catId)) continue;
      const visible = item.showInAllCategories !== false && item.showInAllCategories !== 'false';
      const order = Number.isFinite(Number(item.allCategoriesOrder)) ? Number(item.allCategoriesOrder) : i + 1;
      await Category.findOneAndUpdate(
        { _id: catId, $or: [{ level: 1 }, { parent: null }] },
        {
          $set: {
            showInAllCategories: visible,
            allCategoriesOrder: order,
          },
        }
      );
    }

    const updated = await Category.find({ $or: [{ level: 1 }, { parent: null }] })
      .sort({ allCategoriesOrder: 1, displayOrder: 1, name: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      message: 'All Categories dropdown layout saved.',
      allCategoriesNav: updated,
    });
  } catch (error) {
    console.error('[ADMIN ALL CATEGORIES MENU ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to update All Categories dropdown layout.',
    });
  }
});

/**
 * PUT /api/admin/categories/reorder-siblings
 * Reorders sibling categories under parentId (and optionally moves moveCategoryId into parentId first).
 * MUST be defined before /categories/:id
 */
router.put('/categories/reorder-siblings', async (req, res) => {
  try {
    await Category.ensureHierarchyIndexes();
    const { parentId = null, orderedIds, moveCategoryId = null } = req.body || {};

    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'orderedIds must be a non-empty array of category IDs.',
      });
    }

    const normalizedParent =
      parentId && String(parentId).trim() !== '' && String(parentId).trim() !== 'null'
        ? String(parentId).trim()
        : '';

    if (moveCategoryId && mongoose.Types.ObjectId.isValid(moveCategoryId)) {
      const movedCat = await Category.findById(moveCategoryId);
      if (!movedCat) {
        return res.status(404).json({ success: false, error: 'Category to move not found.' });
      }
      const oldParentStr = idToStr(movedCat.parent);
      if (oldParentStr !== normalizedParent) {
        try {
          await applyCategoryParentMove(movedCat, normalizedParent);
        } catch (moveErr) {
          return res.status(moveErr.statusCode || 400).json({
            success: false,
            error: moveErr.message,
          });
        }
        await movedCat.save();
        const touchedIds = [movedCat._id];
        await recursivelySyncCategoryDescendants(movedCat, touchedIds);
        await syncProductsCategoryChain(touchedIds);
      }
    }

    for (let i = 0; i < orderedIds.length; i++) {
      const cid = orderedIds[i];
      if (!cid || !mongoose.Types.ObjectId.isValid(cid)) continue;
      await Category.findByIdAndUpdate(cid, { $set: { displayOrder: i + 1 } });
    }

    return res.status(200).json({
      success: true,
      message: 'Category order updated successfully.',
    });
  } catch (error) {
    console.error('[ADMIN REORDER SIBLINGS ERROR]:', error);
    return res.status(error.code === 11000 ? 400 : 500).json({
      success: false,
      error:
        error.code === 11000
          ? 'A category with that name already exists at this level.'
          : error.message || 'Failed to reorder sibling categories.',
    });
  }
});

// Shared helpers for recursive category move depth validation, ancestor sync, product chain sync & duplication
function computeSubtreeMaxDepth(rootId, allCats) {
  const childrenMap = new Map();
  allCats.forEach((c) => {
    const pid = idToStr(c.parent);
    if (!pid) return;
    if (!childrenMap.has(pid)) childrenMap.set(pid, []);
    childrenMap.get(pid).push(idToStr(c._id));
  });

  function depthFrom(nodeId, seen) {
    if (seen.has(nodeId)) return 0;
    seen.add(nodeId);
    const kids = childrenMap.get(nodeId) || [];
    if (kids.length === 0) return 0;
    let maxChild = 0;
    for (const kid of kids) {
      const d = 1 + depthFrom(kid, seen);
      if (d > maxChild) maxChild = d;
    }
    return maxChild;
  }

  return depthFrom(idToStr(rootId), new Set());
}

async function recursivelySyncCategoryDescendants(parentDoc, touchedIds) {
  const directChildren = await Category.find({ parent: parentDoc._id });
  for (const child of directChildren) {
    const nextLevel = Math.min(3, (parentDoc.level || 1) + 1);
    const nextAncestors = [...(parentDoc.ancestors || []), parentDoc._id];
    child.level = nextLevel;
    child.ancestors = nextAncestors;
    child.showInDesktopNav = false;
    child.desktopNavOrder = 99;
    await child.save();
    touchedIds.push(child._id);
    await recursivelySyncCategoryDescendants(child, touchedIds);
  }
}

async function syncProductsCategoryChain(touchedCategoryIds) {
  if (!Array.isArray(touchedCategoryIds) || touchedCategoryIds.length === 0) return;
  const allCats = await Category.find({}, '_id parent level ancestors').lean();
  const catMap = new Map(allCats.map((c) => [idToStr(c._id), c]));

  const affectedProducts = await Product.find({
    $or: [
      { category: { $in: touchedCategoryIds } },
      { subcategory: { $in: touchedCategoryIds } },
      { subSubcategory: { $in: touchedCategoryIds } },
    ],
  });

  for (const prod of affectedProducts) {
    const deepestId = prod.subSubcategory || prod.subcategory || prod.category;
    const node = deepestId ? catMap.get(idToStr(deepestId)) : null;
    if (!node) continue;

    const lvl = Number(node.level) || (node.parent ? 2 : 1);
    const anc = Array.isArray(node.ancestors) ? node.ancestors : [];
    let nextCat = prod.category;
    let nextSub = null;
    let nextSubSub = null;

    if (lvl === 1) {
      nextCat = node._id;
      nextSub = null;
      nextSubSub = null;
    } else if (lvl === 2) {
      nextCat = anc[0] || node.parent || prod.category;
      nextSub = node._id;
      nextSubSub = null;
    } else {
      nextCat = anc[0] || prod.category;
      nextSub = anc[1] || node.parent || null;
      nextSubSub = node._id;
    }

    const changed =
      idToStr(prod.category) !== idToStr(nextCat) ||
      idToStr(prod.subcategory) !== idToStr(nextSub) ||
      idToStr(prod.subSubcategory) !== idToStr(nextSubSub);

    if (changed) {
      prod.category = nextCat;
      prod.subcategory = nextSub;
      prod.subSubcategory = nextSubSub;
      await prod.save();
    }
  }
}

async function applyCategoryParentMove(category, normalizedParent) {
  const allCats = await Category.find({}, '_id parent level ancestors').lean();
  const idStr = idToStr(category._id);

  if (!normalizedParent) {
    category.parent = null;
    category.level = 1;
    category.ancestors = [];
    return;
  }

  if (normalizedParent === idStr) {
    const err = new Error('A category cannot be its own parent.');
    err.statusCode = 400;
    throw err;
  }
  if (!mongoose.Types.ObjectId.isValid(normalizedParent)) {
    const err = new Error('Invalid parent category ID.');
    err.statusCode = 400;
    throw err;
  }

  const parentDoc = await Category.findById(normalizedParent);
  if (!parentDoc) {
    const err = new Error('Parent category not found.');
    err.statusCode = 404;
    throw err;
  }
  if ((parentDoc.ancestors || []).map(idToStr).includes(idStr)) {
    const err = new Error('Circular parent reference is not allowed.');
    err.statusCode = 400;
    throw err;
  }

  const parentLevel = parentDoc.level || (parentDoc.parent ? 2 : 1);
  const subtreeDepth = computeSubtreeMaxDepth(idStr, allCats);
  if (parentLevel + 1 + subtreeDepth > 3) {
    const err = new Error(
      `Cannot move "${category.name}" here because its branch depth would exceed 3 levels (L1 → L2 → L3).`
    );
    err.statusCode = 400;
    throw err;
  }

  category.parent = parentDoc._id;
  category.level = parentLevel + 1;
  category.ancestors = [...(parentDoc.ancestors || []), parentDoc._id];
  if (category.level > 1) {
    category.showInDesktopNav = false;
    category.desktopNavOrder = 99;
  }
}

const uploadCategoryImages = uploadBanner.fields([
  { name: 'heroDesktopImage', maxCount: 1 },
  { name: 'heroMobileImage', maxCount: 1 },
  { name: 'cardImage', maxCount: 1 },
]);

/**
 * POST /api/admin/categories
 * Create a new category / subcategory / sub-subcategory with optional hero & card images
 */
router.post('/categories', uploadCategoryImages, async (req, res) => {
  try {
    await Category.ensureHierarchyIndexes();
    let { name, slug, parent, displayOrder, description, showInDesktopNav, desktopNavOrder, showInAllCategories, isActive } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Category name is required.',
      });
    }

    // Resolve parent & level
    let parentId = null;
    let level = 1;
    let ancestors = [];
    let parentSlug = '';

    if (parent && String(parent).trim() && String(parent).trim() !== 'null') {
      if (!mongoose.Types.ObjectId.isValid(parent)) {
        return res.status(400).json({ success: false, error: 'Invalid parent category ID.' });
      }
      const parentDoc = await Category.findById(parent);
      if (!parentDoc) {
        return res.status(404).json({ success: false, error: 'Parent category not found.' });
      }
      const parentLevel = parentDoc.level || (parentDoc.parent ? 2 : 1);
      if (parentLevel >= 3) {
        return res.status(400).json({
          success: false,
          error: 'Maximum hierarchy depth is 3 levels (Category -> Subcategory -> Sub-Subcategory).',
        });
      }
      parentId = parentDoc._id;
      level = parentLevel + 1;
      ancestors = [...(parentDoc.ancestors || []), parentDoc._id];
      parentSlug = parentDoc.slug || '';
    }

    let finalSlug = (slug || (parentSlug ? `${parentSlug}-${name}` : name))
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    if (!finalSlug) finalSlug = `cat-${Date.now().toString().slice(-4)}`;

    const existing = await Category.findOne({ slug: finalSlug });
    if (existing) {
      finalSlug = `${finalSlug}-${Date.now().toString().slice(-4)}`;
    }

    let heroDesktopImage = '';
    let heroMobileImage = '';
    let cardImage = '';

    if (req.files) {
      if (req.files.heroDesktopImage && req.files.heroDesktopImage[0]) {
        heroDesktopImage = `assets/images/banners/${req.files.heroDesktopImage[0].filename}`;
      }
      if (req.files.heroMobileImage && req.files.heroMobileImage[0]) {
        heroMobileImage = `assets/images/banners/${req.files.heroMobileImage[0].filename}`;
      }
      if (req.files.cardImage && req.files.cardImage[0]) {
        cardImage = `assets/images/banners/${req.files.cardImage[0].filename}`;
      }
    }
    if (!heroDesktopImage && req.body.heroDesktopImage) heroDesktopImage = req.body.heroDesktopImage;
    if (!heroMobileImage && req.body.heroMobileImage) heroMobileImage = req.body.heroMobileImage;
    if (!cardImage && req.body.cardImage) cardImage = req.body.cardImage;

    const newCategory = new Category({
      name: name.trim(),
      slug: finalSlug,
      description: description ? String(description).trim() : '',
      parent: parentId,
      level,
      ancestors,
      displayOrder: Number.isFinite(Number(displayOrder)) ? Number(displayOrder) : 0,
      showInDesktopNav: level === 1 && (showInDesktopNav === true || showInDesktopNav === 'true'),
      desktopNavOrder: Number(desktopNavOrder) || 99,
      showInAllCategories: level === 1 ? (showInAllCategories === undefined ? true : (showInAllCategories === true || showInAllCategories === 'true')) : false,
      isActive: isActive !== undefined ? (isActive === true || isActive === 'true') : true,
      heroDesktopImage,
      heroMobileImage,
      cardImage,
    });

    await newCategory.save();

    return res.status(201).json({
      success: true,
      message: `${level === 1 ? 'Category' : level === 2 ? 'Subcategory' : 'Sub-Subcategory'} "${newCategory.name}" created successfully.`,
      category: {
        _id: newCategory._id,
        name: newCategory.name,
        slug: newCategory.slug,
        description: newCategory.description || '',
        parent: newCategory.parent || null,
        level: newCategory.level,
        ancestors: newCategory.ancestors || [],
        displayOrder: newCategory.displayOrder || 0,
        showInDesktopNav: newCategory.showInDesktopNav,
        desktopNavOrder: newCategory.desktopNavOrder,
        showInAllCategories: newCategory.showInAllCategories !== false,
        allCategoriesOrder: newCategory.allCategoriesOrder !== undefined ? newCategory.allCategoriesOrder : 999,
        isActive: newCategory.isActive,
        heroDesktopImage: newCategory.heroDesktopImage || '',
        heroMobileImage: newCategory.heroMobileImage || '',
        cardImage: newCategory.cardImage || '',
        productCount: 0,
        totalProductCount: 0,
        childCount: 0,
      },
    });
  } catch (error) {
    console.error('[ADMIN CREATE CATEGORY ERROR]:', error);
    return res.status(error.code === 11000 ? 400 : 500).json({
      success: false,
      error:
        error.code === 11000
          ? 'A category with this name or slug already exists at this level.'
          : error.message || 'Failed to create category.',
    });
  }
});

/**
 * PUT /api/admin/categories/:id
 * Update category / subcategory / sub-subcategory, reparent safely, and propagate ancestors to children
 */
router.put('/categories/:id', uploadCategoryImages, async (req, res) => {
  try {
    await Category.ensureHierarchyIndexes();
    const { id } = req.params;
    let { name, slug, parent, displayOrder, description, showInDesktopNav, desktopNavOrder, showInAllCategories, isActive } = req.body;

    const category = await Category.findById(id);
    if (!category) {
      return res.status(404).json({
        success: false,
        error: 'Category not found.',
      });
    }

    const oldParentStr = idToStr(category.parent);
    const parentChanged =
      parent !== undefined &&
      (parent && String(parent).trim() !== '' && String(parent).trim() !== 'null'
        ? String(parent).trim()
        : '') !== oldParentStr;

    if (parent !== undefined) {
      const normalizedParent =
        parent && String(parent).trim() !== '' && String(parent).trim() !== 'null'
          ? String(parent).trim()
          : '';

      if (normalizedParent !== oldParentStr) {
        try {
          await applyCategoryParentMove(category, normalizedParent);
        } catch (moveErr) {
          return res.status(moveErr.statusCode || 400).json({
            success: false,
            error: moveErr.message,
          });
        }
      }
    }

    if (name && name.trim()) category.name = name.trim();
    if (slug && slug.trim()) {
      category.slug = slug.toLowerCase().trim().replace(/[^a-z0-9-]+/g, '-').replace(/(^-|-$)/g, '');
    }
    if (description !== undefined) category.description = String(description).trim();
    if (displayOrder !== undefined && Number.isFinite(Number(displayOrder))) {
      category.displayOrder = Number(displayOrder);
    }
    if (showInDesktopNav !== undefined && (category.level === 1 || !category.parent)) {
      category.showInDesktopNav = showInDesktopNav === true || showInDesktopNav === 'true';
    }
    if (desktopNavOrder !== undefined) {
      category.desktopNavOrder = Number(desktopNavOrder) || 99;
    }
    if (category.level === 1 || !category.parent) {
      if (showInAllCategories !== undefined) {
        category.showInAllCategories = showInAllCategories === true || showInAllCategories === 'true';
      }
    } else {
      category.showInAllCategories = false;
    }
    if (isActive !== undefined) {
      category.isActive = isActive === true || isActive === 'true';
    }

    if (req.files) {
      if (req.files.heroDesktopImage && req.files.heroDesktopImage[0]) {
        category.heroDesktopImage = `assets/images/banners/${req.files.heroDesktopImage[0].filename}`;
      }
      if (req.files.heroMobileImage && req.files.heroMobileImage[0]) {
        category.heroMobileImage = `assets/images/banners/${req.files.heroMobileImage[0].filename}`;
      }
      if (req.files.cardImage && req.files.cardImage[0]) {
        category.cardImage = `assets/images/banners/${req.files.cardImage[0].filename}`;
      }
    }
    if (req.body.heroDesktopImage !== undefined && typeof req.body.heroDesktopImage === 'string') {
      category.heroDesktopImage = req.body.heroDesktopImage;
    }
    if (req.body.heroMobileImage !== undefined && typeof req.body.heroMobileImage === 'string') {
      category.heroMobileImage = req.body.heroMobileImage;
    }
    if (req.body.cardImage !== undefined && typeof req.body.cardImage === 'string') {
      category.cardImage = req.body.cardImage;
    }

    await category.save();

    // Recursively propagate updated ancestors/level to all descendants and sync product chains when hierarchy moved
    if (parentChanged) {
      const touchedIds = [category._id];
      await recursivelySyncCategoryDescendants(category, touchedIds);
      await syncProductsCategoryChain(touchedIds);
    }

    return res.status(200).json({
      success: true,
      message: `Category "${category.name}" updated successfully.`,
      category: {
        _id: category._id,
        name: category.name,
        slug: category.slug,
        description: category.description || '',
        parent: category.parent || null,
        level: category.level || 1,
        ancestors: category.ancestors || [],
        displayOrder: category.displayOrder || 0,
        showInDesktopNav: category.showInDesktopNav,
        desktopNavOrder: category.desktopNavOrder,
        showInAllCategories: category.showInAllCategories !== false,
        allCategoriesOrder: category.allCategoriesOrder !== undefined ? category.allCategoriesOrder : 999,
        isActive: category.isActive,
        heroDesktopImage: category.heroDesktopImage || '',
        heroMobileImage: category.heroMobileImage || '',
        cardImage: category.cardImage || '',
      },
    });
  } catch (error) {
    console.error('[ADMIN UPDATE CATEGORY ERROR]:', error);
    return res.status(error.code === 11000 ? 400 : 500).json({
      success: false,
      error:
        error.code === 11000
          ? 'A category with this name or slug already exists at this level.'
          : error.message || 'Failed to update category.',
    });
  }
});

/**
 * POST /api/admin/categories/:id/move
 * Moves a category (and its valid subtree) under targetParentId or root (null),
 * recursively syncing child/grandchild ancestors & affected products.
 */
router.post('/categories/:id/move', async (req, res) => {
  try {
    await Category.ensureHierarchyIndexes();
    const { id } = req.params;
    const { targetParentId, displayOrder } = req.body;

    const category = await Category.findById(id);
    if (!category) {
      return res.status(404).json({ success: false, error: 'Category not found.' });
    }

    const oldParentStr = idToStr(category.parent);
    const normalizedParent =
      targetParentId && String(targetParentId).trim() !== '' && String(targetParentId).trim() !== 'null'
        ? String(targetParentId).trim()
        : '';

    if (normalizedParent !== oldParentStr) {
      try {
        await applyCategoryParentMove(category, normalizedParent);
      } catch (moveErr) {
        return res.status(moveErr.statusCode || 400).json({
          success: false,
          error: moveErr.message,
        });
      }
    }

    if (displayOrder !== undefined && Number.isFinite(Number(displayOrder))) {
      category.displayOrder = Number(displayOrder);
    }

    await category.save();

    if (normalizedParent !== oldParentStr) {
      const touchedIds = [category._id];
      await recursivelySyncCategoryDescendants(category, touchedIds);
      await syncProductsCategoryChain(touchedIds);
    }

    return res.status(200).json({
      success: true,
      message: `Moved "${category.name}" cleanly to Level ${category.level}.`,
      category,
    });
  } catch (error) {
    console.error('[ADMIN MOVE CATEGORY ERROR]:', error);
    return res.status(error.code === 11000 ? 400 : 500).json({
      success: false,
      error:
        error.code === 11000
          ? 'A category with that name already exists inside the target parent.'
          : error.message || 'Failed to move category.',
    });
  }
});

/**
 * POST /api/admin/categories/:id/duplicate
 * Duplicates a category (and optionally its child subcategories/sub-subcategories) under targetParentId or root.
 * Keeps existing Product documents safely linked to the original category IDs.
 */
router.post('/categories/:id/duplicate', async (req, res) => {
  try {
    await Category.ensureHierarchyIndexes();
    const { id } = req.params;
    const { targetParentId = null, includeChildren = true } = req.body || {};

    const sourceCat = await Category.findById(id).lean();
    if (!sourceCat) {
      return res.status(404).json({ success: false, error: 'Source category not found.' });
    }

    const allCats = await Category.find({}).lean();
    const shouldIncludeChildren = includeChildren !== false && includeChildren !== 'false';
    const copyDepth = shouldIncludeChildren ? computeSubtreeMaxDepth(id, allCats) : 0;

    let targetParentDoc = null;
    let targetLevel = 1;
    let targetAncestors = [];
    const normalizedTargetId =
      targetParentId && String(targetParentId).trim() !== '' && String(targetParentId).trim() !== 'null'
        ? String(targetParentId).trim()
        : '';

    if (normalizedTargetId) {
      if (!mongoose.Types.ObjectId.isValid(normalizedTargetId)) {
        return res.status(400).json({ success: false, error: 'Invalid target parent category ID.' });
      }
      targetParentDoc = allCats.find((c) => idToStr(c._id) === normalizedTargetId) || null;
      if (!targetParentDoc) {
        return res.status(404).json({ success: false, error: 'Target parent category not found.' });
      }
      // Prevent duplicating a node into itself or its own descendant when copying with children
      if (
        normalizedTargetId === idToStr(sourceCat._id) ||
        (shouldIncludeChildren && (targetParentDoc.ancestors || []).map(idToStr).includes(idToStr(sourceCat._id)))
      ) {
        return res.status(400).json({
          success: false,
          error: 'Cannot duplicate a category branch inside itself.',
        });
      }
      const pLevel = Number(targetParentDoc.level) || (targetParentDoc.parent ? 2 : 1);
      targetLevel = pLevel + 1;
      targetAncestors = [...(targetParentDoc.ancestors || []), targetParentDoc._id];
    }

    if (targetLevel + copyDepth > 3) {
      return res.status(400).json({
        success: false,
        error: `Cannot duplicate "${sourceCat.name}" here: resulting depth (${targetLevel + copyDepth}) would exceed Level 3. Uncheck "Include children" or pick a higher parent.`,
      });
    }

    const usedSlugs = new Set(allCats.map((c) => String(c.slug || '').toLowerCase()).filter(Boolean));
    const siblingsByParent = new Map();
    allCats.forEach((c) => {
      const pk = idToStr(c.parent) || '__root__';
      if (!siblingsByParent.has(pk)) siblingsByParent.set(pk, new Set());
      siblingsByParent.get(pk).add(String(c.name || '').trim().toLowerCase());
    });

    const pickUniqueSiblingName = (baseName, parentObjId) => {
      const pk = idToStr(parentObjId) || '__root__';
      if (!siblingsByParent.has(pk)) siblingsByParent.set(pk, new Set());
      const taken = siblingsByParent.get(pk);
      const trimmed = String(baseName || 'Category').trim();
      if (!taken.has(trimmed.toLowerCase())) {
        taken.add(trimmed.toLowerCase());
        return trimmed;
      }
      let candidate = `${trimmed} (Copy)`;
      let counter = 2;
      while (taken.has(candidate.toLowerCase())) {
        candidate = `${trimmed} (Copy ${counter})`;
        counter += 1;
      }
      taken.add(candidate.toLowerCase());
      return candidate;
    };

    const pickUniqueSlug = (nameText, parentSlugStr) => {
      const cleanName = String(nameText || 'category')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'category';
      const base = parentSlugStr ? `${parentSlugStr}-${cleanName}` : cleanName;
      let candidate = base;
      if (usedSlugs.has(candidate)) {
        candidate = `${base}-copy`;
      }
      let idx = 2;
      while (usedSlugs.has(candidate)) {
        candidate = `${base}-copy-${idx}`;
        idx += 1;
      }
      usedSlugs.add(candidate);
      return candidate;
    };

    const childrenByParent = new Map();
    allCats.forEach((c) => {
      const pk = idToStr(c.parent);
      if (!pk) return;
      if (!childrenByParent.has(pk)) childrenByParent.set(pk, []);
      childrenByParent.get(pk).push(c);
    });
    childrenByParent.forEach((list) =>
      list.sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0) || String(a.name).localeCompare(String(b.name)))
    );

    let createdCount = 0;
    async function cloneNode(node, parentIdObj, parentSlugStr, levelNum, ancestorIds) {
      const finalName = pickUniqueSiblingName(node.name, parentIdObj);
      const finalSlug = pickUniqueSlug(node.name, parentSlugStr);
      const created = await Category.create({
        name: finalName,
        slug: finalSlug,
        description: node.description || '',
        parent: parentIdObj || null,
        level: levelNum,
        ancestors: ancestorIds,
        displayOrder: Number.isFinite(Number(node.displayOrder)) ? Number(node.displayOrder) : 0,
        showInDesktopNav: false,
        desktopNavOrder: 99,
        showInAllCategories: levelNum === 1,
        allCategoriesOrder: 999,
        isActive: node.isActive !== false,
        heroDesktopImage: node.heroDesktopImage || '',
        heroMobileImage: node.heroMobileImage || '',
        cardImage: node.cardImage || '',
      });
      createdCount += 1;

      if (shouldIncludeChildren && levelNum < 3) {
        const kids = childrenByParent.get(idToStr(node._id)) || [];
        for (const kid of kids) {
          await cloneNode(
            kid,
            created._id,
            created.slug,
            levelNum + 1,
            [...ancestorIds, created._id]
          );
        }
      }
      return created;
    }

    const clonedRoot = await cloneNode(
      sourceCat,
      targetParentDoc ? targetParentDoc._id : null,
      targetParentDoc ? targetParentDoc.slug : '',
      targetLevel,
      targetAncestors
    );

    return res.status(201).json({
      success: true,
      message: `Duplicated "${sourceCat.name}"${createdCount > 1 ? ` with ${createdCount - 1} child categories` : ''}.`,
      createdCount,
      category: clonedRoot,
    });
  } catch (error) {
    console.error('[ADMIN DUPLICATE CATEGORY ERROR]:', error);
    return res.status(error.code === 11000 ? 400 : 500).json({
      success: false,
      error:
        error.code === 11000
          ? 'Duplicate category name or slug conflict.'
          : error.message || 'Failed to duplicate category.',
    });
  }
});

/**
 * PATCH /api/admin/categories/:id/visibility
 * Toggle isActive on a category and cascade recursively to all L2/L3 descendants.
 */
router.patch('/categories/:id/visibility', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, error: 'Invalid category ID.' });
    }

    const category = await Category.findById(id).lean();
    if (!category) {
      return res.status(404).json({ success: false, error: 'Category not found.' });
    }

    const { isActive } = req.body || {};
    const nextActive =
      isActive !== undefined
        ? (isActive === true || isActive === 'true')
        : category.isActive === false;

    const allCats = await Category.find({}, '_id parent ancestors').lean();
    const targetIds = collectDescendantIds(category, allCats);

    const updateRes = await Category.updateMany(
      { _id: { $in: targetIds } },
      { $set: { isActive: nextActive } }
    );

    const updatedCount = updateRes.modifiedCount !== undefined ? updateRes.modifiedCount : targetIds.length;
    const childCount = Math.max(0, targetIds.length - 1);

    return res.status(200).json({
      success: true,
      categoryId: String(category._id),
      isActive: nextActive,
      updatedCount: targetIds.length,
      modifiedCount: updatedCount,
      descendantCount: childCount,
      message: `${nextActive ? 'Unhidden' : 'Hidden'} "${category.name}"${childCount > 0 ? ` and ${childCount} child ${childCount === 1 ? 'category' : 'categories'}` : ''}.`,
    });
  } catch (error) {
    console.error('[ADMIN CATEGORY VISIBILITY ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to update category visibility.',
    });
  }
});

/**
 * DELETE /api/admin/categories/:id
 * Delete category with child category and product assignment safeguards
 */
router.delete('/categories/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const category = await Category.findById(id);
    if (!category) {
      return res.status(404).json({
        success: false,
        error: 'Category not found.',
      });
    }

    // Safeguard 1: Check child subcategories/sub-subcategories
    const childCount = await Category.countDocuments({ parent: id });
    if (childCount > 0) {
      return res.status(400).json({
        success: false,
        error: `Cannot delete "${category.name}". It contains ${childCount} child categor${childCount === 1 ? 'y' : 'ies'}. Please delete or move child categories first.`,
        childCount,
      });
    }

    // Safeguard 2: Check if products reference this category at any level
    const assignedProductsCount = await Product.countDocuments({
      $or: [{ category: id }, { subcategory: id }, { subSubcategory: id }],
    });
    if (assignedProductsCount > 0) {
      return res.status(400).json({
        success: false,
        error: `Cannot delete "${category.name}". It currently has ${assignedProductsCount} product(s) assigned. Please reassign or delete these products first.`,
        productCount: assignedProductsCount,
      });
    }

    await Category.findByIdAndDelete(id);

    return res.status(200).json({
      success: true,
      message: `Category "${category.name}" deleted successfully.`,
      deletedId: id,
    });
  } catch (error) {
    console.error('[ADMIN DELETE CATEGORY ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to delete category.',
    });
  }
});

// ==========================================================================
// 4. ORDERS MANAGEMENT
// ==========================================================================

/**
 * GET /api/admin/orders
 * Returns all real orders from MongoDB (hype-ecommerce) sorted by createdAt: -1,
 * enriching item thumbnails with Product.images[0] fallback if needed,
 * and returning live KPI metrics.
 */
router.get('/orders', protectAdmin, async (req, res) => {
  try {
    const { status, search } = req.query;
    const filter = {};

    if (status && status !== 'all') {
      const sLower = status.toLowerCase();
      const sTitle = status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
      filter.$or = [
        { status: sTitle },
        { status: sLower },
        { orderStatus: sTitle },
        { orderStatus: sLower },
      ];
    }

    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i');
      const searchConditions = [
        { orderNumber: searchRegex },
        { 'customer.name': searchRegex },
        { 'customer.email': searchRegex },
        { 'customer.phone': searchRegex },
        { 'shippingAddress.fullName': searchRegex },
        { 'shippingAddress.city': searchRegex },
        { 'shippingAddress.phone': searchRegex },
        { 'items.title': searchRegex },
        { 'items.name': searchRegex },
        { trackingId: searchRegex },
      ];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchConditions }];
        delete filter.$or;
      } else {
        filter.$or = searchConditions;
      }
    }

    const orders = await Order.find(filter).sort({ createdAt: -1 }).lean();

    // Collect productIds for any items missing images
    const missingProductIds = [];
    orders.forEach((o) => {
      if (Array.isArray(o.items)) {
        o.items.forEach((it) => {
          if ((!it.image || it.image.trim() === '') && it.productId) {
            missingProductIds.push(it.productId);
          }
        });
      }
    });

    let productMap = new Map();
    if (missingProductIds.length > 0) {
      const products = await Product.find({ _id: { $in: missingProductIds } }).select('images').lean();
      products.forEach((p) => {
        if (Array.isArray(p.images) && p.images.length > 0) {
          productMap.set(String(p._id), p.images[0]);
        }
      });
    }

    // Enrich orders items with image fallback & normalized title/status
    const enrichedOrders = orders.map((o) => {
      const rawStatus = o.status || o.orderStatus || 'Pending';
      const normStatus = rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1).toLowerCase();

      const enrichedItems = (o.items || []).map((it) => {
        let img = it.image || '';
        if ((!img || img.trim() === '') && it.productId && productMap.has(String(it.productId))) {
          img = productMap.get(String(it.productId));
        }
        return {
          ...it,
          title: it.title || it.name || 'HYPE Item',
          name: it.name || it.title || 'HYPE Item',
          image: img,
        };
      });

      return {
        ...o,
        status: normStatus,
        orderStatus: normStatus.toLowerCase(),
        items: enrichedItems,
      };
    });

    // Compute live KPI metrics across ALL orders in database
    const allOrders = await Order.find().select('status orderStatus totalAmount').lean();
    let totalOrders = allOrders.length;
    let pendingCount = 0;
    let activeFulfillmentCount = 0;
    let deliveredCount = 0;
    let totalRevenue = 0;

    allOrders.forEach((o) => {
      const st = (o.status || o.orderStatus || 'Pending').toLowerCase();
      if (st === 'pending') {
        pendingCount++;
      } else if (['confirmed', 'processing', 'shipped'].includes(st)) {
        activeFulfillmentCount++;
      } else if (st === 'delivered') {
        deliveredCount++;
        totalRevenue += (Number(o.totalAmount) || 0);
      }
    });

    return res.status(200).json({
      success: true,
      count: enrichedOrders.length,
      kpis: {
        totalOrders,
        pendingCount,
        activeFulfillmentCount,
        deliveredCount,
        totalRevenue,
      },
      orders: enrichedOrders,
    });
  } catch (error) {
    console.error('[ADMIN GET ORDERS ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve orders from hype-ecommerce.',
    });
  }
});

/**
 * PATCH /api/admin/orders/:id/status
 * Updates order.status, trackingId, adminNotes, and paymentStatus
 */
router.patch('/orders/:id/status', protectAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, orderStatus, trackingId, adminNotes, paymentStatus } = req.body;

    const order = await Order.findById(id);
    if (!order) {
      return res.status(404).json({
        success: false,
        error: 'Order not found.',
      });
    }

    const requestedStatus = status || orderStatus;
    if (requestedStatus) {
      const validStatuses = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
      const normalized = validStatuses.find(
        (v) => v.toLowerCase() === String(requestedStatus).trim().toLowerCase()
      );
      if (!normalized) {
        return res.status(400).json({
          success: false,
          error: `Invalid status '${requestedStatus}'. Allowed: ${validStatuses.join(', ')}`,
        });
      }
      order.status = normalized;
      order.orderStatus = normalized.toLowerCase();
    }

    if (trackingId !== undefined) {
      order.trackingId = String(trackingId).trim();
    }

    if (adminNotes !== undefined) {
      order.adminNotes = String(adminNotes).trim();
    }

    if (paymentStatus) {
      order.paymentStatus = String(paymentStatus).toLowerCase();
    }

    await order.save();

    return res.status(200).json({
      success: true,
      message: `Order #${order.orderNumber} updated successfully.`,
      order,
    });
  } catch (error) {
    console.error('[ADMIN UPDATE ORDER STATUS ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to update order status.',
    });
  }
});

/**
 * DELETE /api/admin/orders/:id
 * Deletes an order from MongoDB
 */
router.delete('/orders/:id', protectAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const order = await Order.findByIdAndDelete(id);
    if (!order) {
      return res.status(404).json({
        success: false,
        error: 'Order not found or already deleted.',
      });
    }

    return res.status(200).json({
      success: true,
      message: `Order #${order.orderNumber} deleted successfully.`,
    });
  } catch (error) {
    console.error('[ADMIN DELETE ORDER ERROR]:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to delete order.',
    });
  }
});

// ==========================================================================
// 8. HOMEPAGE BANNERS MANAGEMENT
// ==========================================================================

// GET /api/admin/banners?type=homepage-hero|promo-banner|all-categories-hero
router.get('/banners', async (req, res, next) => {
  try {
    const { type = 'homepage-hero' } = req.query;
    const banners = await Banner.find({ type }).sort({ slotNumber: 1 }).lean();

    if (type === 'homepage-hero') {
      const existingMap = new Map(banners.map((b) => [Number(b.slotNumber), b]));
      const fullSlots = [];
      for (let s = 1; s <= 3; s++) {
        if (existingMap.has(s)) {
          const doc = existingMap.get(s);
          fullSlots.push({
            ...doc,
            slotNumber: s,
            isActive: Boolean(doc.isActive),
            isPlaceholder: false,
          });
        } else {
          fullSlots.push({
            type: 'homepage-hero',
            slotNumber: s,
            desktopImage: 'assets/images/banners/hero-1.png',
            mobileImage: 'assets/images/banners/hero-1.png',
            redirectUrl: 'categories.html',
            isActive: s === 1,
            isPlaceholder: true,
          });
        }
      }
      return res.status(200).json({
        success: true,
        count: fullSlots.length,
        data: fullSlots,
      });
    }

    if (type === 'promo-banner') {
      const existingMap = new Map(banners.map((b) => [Number(b.slotNumber), b]));
      const fullSlots = [];
      const defaultImgs = [
        'assets/images/categories/men1.png',
        'assets/images/categories/men2.png',
        'assets/images/categories/women1.png',
        'assets/images/categories/women2.png',
      ];
      const defaultUrls = [
        'categories.html?cat=men',
        'categories.html?cat=men',
        'categories.html?cat=women',
        'categories.html?cat=women',
      ];
      for (let s = 1; s <= 4; s++) {
        if (existingMap.has(s)) {
          const doc = existingMap.get(s);
          fullSlots.push({
            ...doc,
            slotNumber: s,
            isActive: Boolean(doc.isActive),
            isPlaceholder: false,
          });
        } else {
          fullSlots.push({
            type: 'promo-banner',
            slotNumber: s,
            desktopImage: defaultImgs[s - 1],
            mobileImage: defaultImgs[s - 1],
            redirectUrl: defaultUrls[s - 1],
            isActive: true,
            isPlaceholder: true,
          });
        }
      }
      return res.status(200).json({
        success: true,
        count: fullSlots.length,
        data: fullSlots,
      });
    }

    if (type === 'all-categories-hero') {
      const banner = banners.find((b) => Number(b.slotNumber) === 1) || {
        type: 'all-categories-hero',
        slotNumber: 1,
        desktopImage: 'assets/images/banners/hero-1.png',
        mobileImage: 'assets/images/banners/hero-1.png',
        redirectUrl: 'categories.html',
        isActive: true,
        isPlaceholder: true,
      };
      return res.status(200).json({
        success: true,
        data: banner,
      });
    }

    res.json({
      success: true,
      count: banners.length,
      data: banners,
    });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/banners/homepage/:slotNumber — Upsert slide by slot (1..3)
router.put(
  '/banners/homepage/:slotNumber',
  uploadBanner.fields([
    { name: 'desktopImage', maxCount: 1 },
    { name: 'mobileImage', maxCount: 1 },
  ]),
  async (req, res, next) => {
    try {
      const slotNumber = parseInt(req.params.slotNumber, 10);
      if (![1, 2, 3].includes(slotNumber)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid slotNumber. Strictly slots 1, 2, or 3 are allowed.',
        });
      }

      const { redirectUrl } = req.body;
      const isActiveBool = req.body.isActive === true || req.body.isActive === 'true';

      let banner = await Banner.findOne({ type: 'homepage-hero', slotNumber });

      let desktopPath = banner ? banner.desktopImage : 'assets/images/banners/hero-1.png';
      let mobilePath = banner ? banner.mobileImage : 'assets/images/banners/hero-1.png';

      if (req.files && req.files.desktopImage && req.files.desktopImage[0]) {
        desktopPath = `assets/images/banners/${req.files.desktopImage[0].filename}`;
      }
      if (req.files && req.files.mobileImage && req.files.mobileImage[0]) {
        mobilePath = `assets/images/banners/${req.files.mobileImage[0].filename}`;
      }

      const updatePayload = {
        type: 'homepage-hero',
        slotNumber,
        desktopImage: desktopPath,
        mobileImage: mobilePath,
        redirectUrl: redirectUrl !== undefined && redirectUrl.trim() !== '' ? redirectUrl.trim() : (banner ? banner.redirectUrl : 'categories.html'),
        isActive: isActiveBool,
      };

      banner = await Banner.findOneAndUpdate(
        { type: 'homepage-hero', slotNumber },
        { $set: updatePayload },
        { upsert: true, new: true, runValidators: true }
      );

      return res.status(200).json({
        success: true,
        data: banner,
        message: `Homepage Banner Slide ${slotNumber} saved successfully.`,
      });
    } catch (error) {
      next(error);
    }
  }
);

// PUT /api/admin/banners/promo/:slotNumber — Upsert 4 mini promo banner slots (1..4)
router.put(
  '/banners/promo/:slotNumber',
  uploadBanner.fields([
    { name: 'desktopImage', maxCount: 1 },
    { name: 'mobileImage', maxCount: 1 },
  ]),
  async (req, res, next) => {
    try {
      const slotNumber = parseInt(req.params.slotNumber, 10);
      if (![1, 2, 3, 4].includes(slotNumber)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid slotNumber. Strictly slots 1, 2, 3, or 4 are allowed for mini promo banners.',
        });
      }

      const { redirectUrl } = req.body;
      const isActiveBool = req.body.isActive !== undefined ? (req.body.isActive === true || req.body.isActive === 'true') : true;

      let banner = await Banner.findOne({ type: 'promo-banner', slotNumber });

      const defaultImgs = [
        'assets/images/categories/men1.png',
        'assets/images/categories/men2.png',
        'assets/images/categories/women1.png',
        'assets/images/categories/women2.png',
      ];
      let desktopPath = banner ? banner.desktopImage : defaultImgs[slotNumber - 1];
      let mobilePath = banner ? banner.mobileImage : defaultImgs[slotNumber - 1];

      if (req.files && req.files.desktopImage && req.files.desktopImage[0]) {
        desktopPath = `assets/images/banners/${req.files.desktopImage[0].filename}`;
      }
      if (req.files && req.files.mobileImage && req.files.mobileImage[0]) {
        mobilePath = `assets/images/banners/${req.files.mobileImage[0].filename}`;
      }

      const updatePayload = {
        type: 'promo-banner',
        slotNumber,
        desktopImage: desktopPath,
        mobileImage: mobilePath,
        redirectUrl: redirectUrl !== undefined && redirectUrl.trim() !== '' ? redirectUrl.trim() : (banner ? banner.redirectUrl : 'categories.html'),
        isActive: isActiveBool,
      };

      banner = await Banner.findOneAndUpdate(
        { type: 'promo-banner', slotNumber },
        { $set: updatePayload },
        { upsert: true, new: true, runValidators: true }
      );

      return res.status(200).json({
        success: true,
        data: banner,
        message: `Homepage Mini Promo Banner #${slotNumber} saved successfully.`,
      });
    } catch (error) {
      next(error);
    }
  }
);

// PUT /api/admin/banners/all-categories-hero — Upsert All-Categories Top Hero Banner
router.put(
  '/banners/all-categories-hero',
  uploadBanner.fields([
    { name: 'desktopImage', maxCount: 1 },
    { name: 'mobileImage', maxCount: 1 },
  ]),
  async (req, res, next) => {
    try {
      const { redirectUrl } = req.body;
      const isActiveBool = req.body.isActive !== undefined ? (req.body.isActive === true || req.body.isActive === 'true') : true;

      let banner = await Banner.findOne({ type: 'all-categories-hero', slotNumber: 1 });

      let desktopPath = banner ? banner.desktopImage : 'assets/images/banners/hero-1.png';
      let mobilePath = banner ? banner.mobileImage : 'assets/images/banners/hero-1.png';

      if (req.files && req.files.desktopImage && req.files.desktopImage[0]) {
        desktopPath = `assets/images/banners/${req.files.desktopImage[0].filename}`;
      }
      if (req.files && req.files.mobileImage && req.files.mobileImage[0]) {
        mobilePath = `assets/images/banners/${req.files.mobileImage[0].filename}`;
      }

      const updatePayload = {
        type: 'all-categories-hero',
        slotNumber: 1,
        desktopImage: desktopPath,
        mobileImage: mobilePath,
        redirectUrl: redirectUrl !== undefined && redirectUrl.trim() !== '' ? redirectUrl.trim() : (banner ? banner.redirectUrl : 'categories.html'),
        isActive: isActiveBool,
      };

      banner = await Banner.findOneAndUpdate(
        { type: 'all-categories-hero', slotNumber: 1 },
        { $set: updatePayload },
        { upsert: true, new: true, runValidators: true }
      );

      return res.status(200).json({
        success: true,
        data: banner,
        message: 'All Categories Page Hero Banner saved successfully.',
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================================================
// 9. ATTENTION BANNERS MANAGEMENT
// ==========================================================================

const uploadAttentionBanner = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const bannerDir = path.join(__dirname, '../../assets/images/banners');
      if (!fs.existsSync(bannerDir)) {
        fs.mkdirSync(bannerDir, { recursive: true });
      }
      cb(null, bannerDir);
    },
    filename: (req, file, cb) => {
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      cb(null, 'att-' + file.fieldname + '-' + uniqueSuffix + ext);
    },
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed.'));
    }
  },
});

const attentionBannerUploadFields = uploadAttentionBanner.fields([
  { name: 'titleImage', maxCount: 1 },
  { name: 'desktopBgImage', maxCount: 1 },
  { name: 'mobileBgImage', maxCount: 1 },
  { name: 'card1Image', maxCount: 1 },
  { name: 'card2Image', maxCount: 1 },
  { name: 'card3Image', maxCount: 1 },
  { name: 'card4Image', maxCount: 1 },
  { name: 'card5Image', maxCount: 1 },
  { name: 'card6Image', maxCount: 1 },
]);

// GET /api/admin/attention-banners — List all Attention Banners
router.get('/attention-banners', async (req, res, next) => {
  try {
    let banners = await AttentionBanner.find().sort({ displayOrder: 1, createdAt: 1 }).lean();

    // Default Seed if DB is completely empty
    if (banners.length === 0) {
      banners = [
        {
          _id: 'default-fresh-drops',
          name: 'Fresh Drops',
          titleImage: 'assets/images/FRESHDROP.png',
          desktopBgImage: 'assets/images/banners/freshdrop-background.jpg',
          mobileBgImage: 'assets/images/banners/freshdrop-background.jpg',
          displayOrder: 1,
          isActive: true,
          cards: [
            { slot: 1, image: 'assets/images/fd-1.png', redirectUrl: 'categories.html?cat=sneakers' },
            { slot: 2, image: 'assets/images/fd-2.png', redirectUrl: 'categories.html?cat=perfumes' },
            { slot: 3, image: 'assets/images/fd-3.png', redirectUrl: 'categories.html?cat=fitness-wearables' },
            { slot: 4, image: 'assets/images/fd-4.png', redirectUrl: 'categories.html' },
          ],
        },
      ];
    }

    res.json({
      success: true,
      count: banners.length,
      data: banners,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/admin/attention-banners/:id — Single Attention Banner
router.get('/attention-banners/:id', async (req, res, next) => {
  try {
    let banner = null;
    if (mongoose.Types.ObjectId.isValid(req.params.id)) {
      banner = await AttentionBanner.findById(req.params.id).lean();
    } else if (req.params.id === 'default-fresh-drops') {
      banner = {
        _id: 'default-fresh-drops',
        name: 'Fresh Drops',
        titleImage: 'assets/images/FRESHDROP.png',
        desktopBgImage: 'assets/images/banners/freshdrop-background.jpg',
        mobileBgImage: 'assets/images/banners/freshdrop-background.jpg',
        displayOrder: 1,
        isActive: true,
        cards: [
          { slot: 1, image: 'assets/images/fd-1.png', redirectUrl: 'categories.html?cat=sneakers' },
          { slot: 2, image: 'assets/images/fd-2.png', redirectUrl: 'categories.html?cat=perfumes' },
          { slot: 3, image: 'assets/images/fd-3.png', redirectUrl: 'categories.html?cat=fitness-wearables' },
          { slot: 4, image: 'assets/images/fd-4.png', redirectUrl: 'categories.html' },
        ],
      };
    }

    if (!banner) {
      return res.status(404).json({ success: false, error: 'Attention Banner not found.' });
    }
    res.json({ success: true, data: banner });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/attention-banners — Create new Attention Banner (supports 4-card & 6-image variants)
router.post('/attention-banners', attentionBannerUploadFields, async (req, res, next) => {
  try {
    const { name, displayOrder, isActive, layoutVariant, addToLayout } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Banner section name is required.' });
    }

    const variant = layoutVariant === '6-image' ? '6-image' : '4-card';
    const cardSlots = variant === '6-image' ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4];

    const titlePath = req.files && req.files.titleImage && req.files.titleImage[0]
      ? `assets/images/banners/${req.files.titleImage[0].filename}`
      : (req.body.titleImage || 'assets/images/FRESHDROP.png');

    const desktopBgPath = req.files && req.files.desktopBgImage && req.files.desktopBgImage[0]
      ? `assets/images/banners/${req.files.desktopBgImage[0].filename}`
      : (req.body.desktopBgImage || 'assets/images/banners/freshdrop-background.jpg');

    const mobileBgPath = req.files && req.files.mobileBgImage && req.files.mobileBgImage[0]
      ? `assets/images/banners/${req.files.mobileBgImage[0].filename}`
      : (req.body.mobileBgImage || 'assets/images/banners/freshdrop-background.jpg');

    const cards = cardSlots.map((slot) => {
      const fileKey = `card${slot}Image`;
      const fallbackSlot = ((slot - 1) % 4) + 1;
      const image = req.files && req.files[fileKey] && req.files[fileKey][0]
        ? `assets/images/banners/${req.files[fileKey][0].filename}`
        : (req.body[fileKey] || `assets/images/fd-${fallbackSlot}.png`);
      const redirectInput = req.body[`card${slot}RedirectUrl`] || req.body[`card${slot}Url`];
      return {
        slot,
        image,
        redirectUrl: redirectInput ? redirectInput.trim() : 'categories.html',
      };
    });

    const banner = new AttentionBanner({
      name: name.trim(),
      layoutVariant: variant,
      titleImage: titlePath,
      desktopBgImage: desktopBgPath,
      mobileBgImage: mobileBgPath,
      cards,
      displayOrder: parseInt(displayOrder, 10) || 1,
      isActive: isActive !== false && isActive !== 'false',
    });

    await banner.save();

    const layoutKey = `attention-banner-${String(banner._id)}`;
    if (addToLayout === true || addToLayout === 'true') {
      const settings = await SiteSettings.getSingleton();
      if (Array.isArray(settings.homepageLayout) && settings.homepageLayout.length > 0) {
        settings.homepageLayout.push({
          key: layoutKey,
          type: 'attention-banner',
          label: banner.name,
          order: settings.homepageLayout.length,
          isVisible: banner.isActive !== false,
          attentionBannerId: String(banner._id),
          bannerType: variant,
          isCustom: true,
        });
        await settings.save();
      }
    }

    res.status(201).json({
      success: true,
      message: `${variant === '6-image' ? '6-Image Showcase Banner' : 'Attention Banner'} "${banner.name}" created successfully.`,
      data: banner,
      layoutKey,
    });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/attention-banners/:id — Update existing Attention Banner
router.put('/attention-banners/:id', attentionBannerUploadFields, async (req, res, next) => {
  try {
    let banner = null;
    if (mongoose.Types.ObjectId.isValid(req.params.id)) {
      banner = await AttentionBanner.findById(req.params.id);
    }

    // If updating the default placeholder, create a real MongoDB document
    if (!banner && req.params.id === 'default-fresh-drops') {
      banner = new AttentionBanner({
        name: 'Fresh Drops',
        titleImage: 'assets/images/FRESHDROP.png',
        desktopBgImage: 'assets/images/banners/freshdrop-background.jpg',
        mobileBgImage: 'assets/images/banners/freshdrop-background.jpg',
        displayOrder: 1,
        isActive: true,
        cards: [
          { slot: 1, image: 'assets/images/fd-1.png', redirectUrl: 'categories.html?cat=sneakers' },
          { slot: 2, image: 'assets/images/fd-2.png', redirectUrl: 'categories.html?cat=perfumes' },
          { slot: 3, image: 'assets/images/fd-3.png', redirectUrl: 'categories.html?cat=fitness-wearables' },
          { slot: 4, image: 'assets/images/fd-4.png', redirectUrl: 'categories.html' },
        ],
      });
    } else if (!banner) {
      return res.status(404).json({ success: false, error: 'Attention Banner not found.' });
    }

    const { name, displayOrder, isActive, layoutVariant } = req.body;
    if (name !== undefined) banner.name = name.trim();
    if (displayOrder !== undefined) banner.displayOrder = parseInt(displayOrder, 10) || banner.displayOrder;
    if (isActive !== undefined) banner.isActive = isActive === true || isActive === 'true';
    const nextVariant = layoutVariant === '6-image' || layoutVariant === '4-card'
      ? layoutVariant
      : (banner.layoutVariant === '6-image' || (banner.cards && banner.cards.length === 6) ? '6-image' : '4-card');
    banner.layoutVariant = nextVariant;

    if (req.files && req.files.titleImage && req.files.titleImage[0]) {
      banner.titleImage = `assets/images/banners/${req.files.titleImage[0].filename}`;
    } else if (req.body && req.body.titleImage) {
      banner.titleImage = req.body.titleImage;
    }

    if (req.files && req.files.desktopBgImage && req.files.desktopBgImage[0]) {
      banner.desktopBgImage = `assets/images/banners/${req.files.desktopBgImage[0].filename}`;
    } else if (req.body && req.body.desktopBgImage) {
      banner.desktopBgImage = req.body.desktopBgImage;
    }

    if (req.files && req.files.mobileBgImage && req.files.mobileBgImage[0]) {
      banner.mobileBgImage = `assets/images/banners/${req.files.mobileBgImage[0].filename}`;
    } else if (req.body && req.body.mobileBgImage) {
      banner.mobileBgImage = req.body.mobileBgImage;
    }

    const existingCardsMap = new Map((banner.cards || []).map((c) => [c.slot, c]));
    const slotList = nextVariant === '6-image' ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4];
    banner.cards = slotList.map((slot) => {
      const fileKey = `card${slot}Image`;
      const existingCard = existingCardsMap.get(slot) || {};
      const fallbackSlot = ((slot - 1) % 4) + 1;
      let image = existingCard.image || `assets/images/fd-${fallbackSlot}.png`;

      if (req.files && req.files[fileKey] && req.files[fileKey][0]) {
        image = `assets/images/banners/${req.files[fileKey][0].filename}`;
      } else if (req.body && req.body[fileKey]) {
        image = req.body[fileKey];
      }

      const redirectInput = req.body && (req.body[`card${slot}RedirectUrl`] || req.body[`card${slot}Url`]);
      const redirectUrl = redirectInput !== undefined ? redirectInput.trim() : (existingCard.redirectUrl || 'categories.html');

      return {
        slot,
        image,
        redirectUrl: redirectUrl || 'categories.html',
      };
    });

    await banner.save();

    res.json({
      success: true,
      message: `Attention Banner "${banner.name}" updated successfully.`,
      data: banner,
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/admin/attention-banners/:id — Delete Attention Banner
router.delete('/attention-banners/:id', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      if (req.params.id === 'default-fresh-drops') {
        return res.json({
          success: true,
          message: 'Default showcase banner reset successfully.',
        });
      }
      return res.status(404).json({ success: false, error: 'Attention Banner not found.' });
    }

    const banner = await AttentionBanner.findByIdAndDelete(req.params.id);
    if (!banner) {
      return res.status(404).json({ success: false, error: 'Attention Banner not found.' });
    }
    res.json({
      success: true,
      message: `Attention Banner "${banner.name}" deleted successfully.`,
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================================================
// 6. HOMEPAGE PRODUCT SECTIONS (SLOTS 1-4)
// ==========================================================================

// GET /api/admin/homepage-sections — List all 4 default + unlimited custom Homepage Product Sections
router.get('/homepage-sections', async (req, res, next) => {
  try {
    const defaultSections = [
      {
        slotNumber: 1,
        title: 'You might also like!',
        filterType: 'latest',
        categorySlug: '',
        productIds: [],
        maxItems: 6,
        viewAllUrl: 'categories.html',
        isActive: true,
        isCustom: false,
      },
      {
        slotNumber: 2,
        title: 'Trending Drops',
        filterType: 'trending',
        categorySlug: '',
        productIds: [],
        maxItems: 6,
        viewAllUrl: 'categories.html',
        isActive: true,
        isCustom: false,
      },
      {
        slotNumber: 3,
        title: 'Streetwear Picks',
        filterType: 'category',
        categorySlug: 'clothing',
        productIds: [],
        maxItems: 6,
        viewAllUrl: 'categories.html?cat=clothing',
        isActive: true,
        isCustom: false,
      },
      {
        slotNumber: 4,
        title: 'Best Sellers',
        filterType: 'latest',
        categorySlug: '',
        productIds: [],
        maxItems: 6,
        viewAllUrl: 'categories.html',
        isActive: true,
        isCustom: false,
      },
    ];

    const dbSections = await HomepageSection.find()
      .populate('productIds', 'name slug price originalPrice images badge category')
      .lean();
    const dbMap = new Map(dbSections.map((s) => [Number(s.slotNumber), s]));

    const baseSections = [1, 2, 3, 4].map((slot) => {
      const fromDb = dbMap.get(slot);
      if (fromDb) return fromDb;
      return defaultSections[slot - 1];
    });
    const customSections = dbSections
      .filter((s) => Number(s.slotNumber) > 4)
      .sort((a, b) => Number(a.slotNumber) - Number(b.slotNumber));

    const sections = [...baseSections, ...customSections];

    res.json({
      success: true,
      count: sections.length,
      data: sections,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/homepage-sections — Create a new dynamic Product Grid Row (slot >= 5) and add to layout
router.post('/homepage-sections', async (req, res, next) => {
  try {
    const { title, filterType, categorySlug, productIds, maxItems, viewAllUrl, isActive } = req.body || {};
    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, error: 'Section title is required.' });
    }

    const chosenFilter = ['latest', 'trending', 'category', 'manual'].includes(filterType)
      ? filterType
      : 'latest';

    const existingAll = await HomepageSection.find({}, 'slotNumber').lean();
    const maxExistingSlot = existingAll.reduce((m, s) => Math.max(m, Number(s.slotNumber) || 0), 4);
    const nextSlot = Math.max(5, maxExistingSlot + 1);

    const cleanIds = Array.isArray(productIds)
      ? productIds.filter((id) => mongoose.Types.ObjectId.isValid(id))
      : [];

    const created = await HomepageSection.create({
      slotNumber: nextSlot,
      isCustom: true,
      title: String(title).trim(),
      filterType: chosenFilter,
      categorySlug: String(categorySlug || '').trim(),
      productIds: cleanIds,
      maxItems: Math.min(Math.max(parseInt(maxItems, 10) || 6, 1), 12),
      viewAllUrl: String(viewAllUrl || 'categories.html').trim() || 'categories.html',
      isActive: isActive !== false && isActive !== 'false',
    });

    const populated = await HomepageSection.findById(created._id)
      .populate('productIds', 'name slug price originalPrice images badge')
      .lean();

    const settings = await SiteSettings.getSingleton();
    if (Array.isArray(settings.homepageLayout) && settings.homepageLayout.length > 0) {
      settings.homepageLayout.push({
        key: `product-section-${nextSlot}`,
        type: 'product-section',
        label: populated.title,
        order: settings.homepageLayout.length,
        isVisible: populated.isActive !== false,
        slotNumber: nextSlot,
        isCustom: true,
      });
      await settings.save();
    }

    return res.status(201).json({
      success: true,
      message: `Product Grid Row "${populated.title}" (Slot #${nextSlot}) created successfully.`,
      data: populated,
      layoutKey: `product-section-${nextSlot}`,
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/admin/homepage-sections/:slotOrId — Delete custom Product Grid Row (slot > 4)
router.delete('/homepage-sections/:slotOrId', async (req, res, next) => {
  try {
    const param = String(req.params.slotOrId || '').trim();
    let section = null;
    if (/^\d+$/.test(param)) {
      section = await HomepageSection.findOne({ slotNumber: Number(param) });
    } else if (mongoose.Types.ObjectId.isValid(param)) {
      section = await HomepageSection.findById(param);
    }

    if (!section) {
      return res.status(404).json({ success: false, error: 'Homepage section not found.' });
    }
    if (Number(section.slotNumber) <= 4 && !section.isCustom) {
      return res.status(400).json({
        success: false,
        error: 'Default homepage slots 1-4 cannot be deleted. Hide them using the visibility toggle instead.',
      });
    }

    const removedSlot = Number(section.slotNumber);
    const removedTitle = section.title;
    await HomepageSection.findByIdAndDelete(section._id);

    const settings = await SiteSettings.getSingleton();
    if (Array.isArray(settings.homepageLayout) && settings.homepageLayout.length > 0) {
      const targetKey = `product-section-${removedSlot}`;
      settings.homepageLayout = settings.homepageLayout
        .filter((b) => b.key !== targetKey)
        .map((b, i) => ({ ...(b.toObject ? b.toObject() : b), order: i }));
      await settings.save();
    }

    return res.json({
      success: true,
      message: `Deleted Product Grid Row "${removedTitle}".`,
    });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/homepage-sections/:slotNumber — Update any Homepage Product Section (unlimited slots)
router.put('/homepage-sections/:slotNumber', async (req, res, next) => {
  try {
    const slotNumber = parseInt(req.params.slotNumber, 10);
    if (!Number.isFinite(slotNumber) || slotNumber < 1) {
      return res.status(400).json({
        success: false,
        error: 'Invalid slotNumber. Must be a positive integer.',
      });
    }

    const { title, filterType, categorySlug, productIds, maxItems, viewAllUrl, isActive } = req.body;

    const updateData = {};
    if (title !== undefined) updateData.title = String(title).trim() || 'You might also like!';
    if (filterType !== undefined) {
      if (!['latest', 'trending', 'category', 'manual'].includes(filterType)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid filterType. Must be latest, trending, category, or manual.',
        });
      }
      updateData.filterType = filterType;
    }
    if (categorySlug !== undefined) updateData.categorySlug = String(categorySlug).trim();
    if (productIds !== undefined) {
      updateData.productIds = Array.isArray(productIds)
        ? productIds.filter((id) => mongoose.Types.ObjectId.isValid(id))
        : [];
    }
    if (maxItems !== undefined) {
      updateData.maxItems = Math.min(Math.max(parseInt(maxItems, 10) || 6, 1), 12);
    }
    if (viewAllUrl !== undefined) updateData.viewAllUrl = String(viewAllUrl).trim() || 'categories.html';
    if (isActive !== undefined) updateData.isActive = isActive === true || isActive === 'true';

    const section = await HomepageSection.findOneAndUpdate(
      { slotNumber },
      { $set: updateData },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).populate('productIds', 'name slug price images badge');

    res.json({
      success: true,
      message: `Homepage Section #${slotNumber} updated successfully.`,
      data: section,
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================================================
// HOMEPAGE LAYOUT STACK MANAGER (GET / PUT / RESET)
// ==========================================================================

/**
 * GET /api/admin/homepage-layout
 * Returns reconciled live homepage stack (merging saved layout with live DB banners/sections)
 */
router.get('/homepage-layout', async (req, res, next) => {
  try {
    const settings = await SiteSettings.getSingleton();
    const resolved = await resolveHomepageLayout(settings.homepageLayout || []);
    return res.json({
      success: true,
      isCustomized: resolved.isCustomized,
      homepageLayout: resolved.layout,
      ...extractPromoBadgeSettings(settings),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/admin/homepage-layout
 * Validates & saves ordered homepage stack + isVisible flags and/or promo badge settings on SiteSettings singleton
 */
router.put('/homepage-layout', async (req, res, next) => {
  try {
    const body = req.body || {};
    const hasLayoutPayload = Array.isArray(body.homepageLayout) || Array.isArray(body.layout);
    const hasPromoPayload =
      body.promoBadgeEnabled !== undefined ||
      body.promoBadgeText !== undefined ||
      body.promoBadgeLink !== undefined;

    if (!hasLayoutPayload && !hasPromoPayload) {
      return res.status(400).json({
        success: false,
        error: 'Provide homepageLayout or promo badge settings to update.',
      });
    }

    const settings = await SiteSettings.getSingleton();

    if (hasLayoutPayload) {
      const rawItems = Array.isArray(body.homepageLayout) ? body.homepageLayout : body.layout;
      if (!rawItems || rawItems.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'homepageLayout array cannot be empty.',
        });
      }

      const allowedTypes = new Set(['hero-carousel', 'promo-grid', 'attention-banner', 'product-section']);
      const seenKeys = new Set();
      const sanitized = [];

      const existingCustomByKey = new Map(
        (settings.homepageLayout || [])
          .filter((ex) => ex && ex.isCustom)
          .map((ex) => [ex.key, ex])
      );

      for (const item of rawItems) {
        if (!item || !item.key || !allowedTypes.has(item.type)) continue;
        const key = String(item.key).trim();
        if (!key || seenKeys.has(key)) continue;
        seenKeys.add(key);

        const prevCustom = existingCustomByKey.get(key);
        const isCustomBlock = Boolean(item.isCustom || (prevCustom && prevCustom.isCustom));
        const customConfig = item.customConfig !== undefined ? item.customConfig : (prevCustom ? prevCustom.customConfig : null);

        sanitized.push({
          key,
          type: item.type,
          label: String(item.label || '').trim(),
          order: sanitized.length,
          isVisible: item.isVisible !== false,
          attentionBannerId: item.attentionBannerId ? String(item.attentionBannerId).trim() : '',
          bannerType: item.bannerType ? String(item.bannerType).trim() : '',
          slotNumber: item.slotNumber !== undefined && item.slotNumber !== null ? Number(item.slotNumber) : null,
          isCustom: isCustomBlock,
          customConfig,
        });
      }

      if (sanitized.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'No valid homepage layout blocks were provided.',
        });
      }

      settings.homepageLayout = sanitized;
    }

    if (body.promoBadgeEnabled !== undefined) {
      settings.promoBadgeEnabled = body.promoBadgeEnabled === true || body.promoBadgeEnabled === 'true';
    }
    if (body.promoBadgeText !== undefined) {
      settings.promoBadgeText = String(body.promoBadgeText || '').trim().slice(0, 140);
    }
    if (body.promoBadgeLink !== undefined) {
      settings.promoBadgeLink = String(body.promoBadgeLink || '').trim().slice(0, 300);
    }

    await settings.save();

    const resolved = await resolveHomepageLayout(settings.homepageLayout);
    return res.json({
      success: true,
      message: hasLayoutPayload
        ? 'Homepage layout saved successfully.'
        : 'Homepage promo badge saved successfully.',
      isCustomized: resolved.isCustomized,
      homepageLayout: resolved.layout,
      ...extractPromoBadgeSettings(settings),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/admin/homepage-layout/reset
 * Clears saved custom layout back to default interleaved stack
 */
router.post('/homepage-layout/reset', async (req, res, next) => {
  try {
    const settings = await SiteSettings.getSingleton();
    settings.homepageLayout = [];
    await settings.save();

    const resolved = await resolveHomepageLayout([]);
    return res.json({
      success: true,
      message: 'Homepage layout reset to default order.',
      isCustomized: false,
      homepageLayout: resolved.layout,
    });
  } catch (error) {
    next(error);
  }
});

const customBlockUploadFields = uploadBanner.fields([
  { name: 'desktopImage', maxCount: 1 },
  { name: 'mobileImage', maxCount: 1 },
  { name: 'slide1Desktop', maxCount: 1 },
  { name: 'slide1Mobile', maxCount: 1 },
  { name: 'slide2Desktop', maxCount: 1 },
  { name: 'slide2Mobile', maxCount: 1 },
  { name: 'slide3Desktop', maxCount: 1 },
  { name: 'slide3Mobile', maxCount: 1 },
  { name: 'card1Image', maxCount: 1 },
  { name: 'card2Image', maxCount: 1 },
  { name: 'card3Image', maxCount: 1 },
  { name: 'card4Image', maxCount: 1 },
]);

/**
 * POST /api/admin/homepage-layout/custom-block
 * Creates a custom Hero Carousel or 4-Card Mini Promo block from the "+ Add Section" modal.
 */
router.post('/homepage-layout/custom-block', customBlockUploadFields, async (req, res, next) => {
  try {
    const { type, label, redirectUrl } = req.body || {};
    if (type !== 'hero-carousel' && type !== 'promo-grid') {
      return res.status(400).json({ success: false, error: 'Unsupported custom block type.' });
    }

    const settings = await SiteSettings.getSingleton();
    if (!Array.isArray(settings.homepageLayout) || settings.homepageLayout.length === 0) {
      const baseLive = await buildLiveHomepageBlocks();
      settings.homepageLayout = baseLive.map((b, idx) => ({
        key: b.key,
        type: b.type,
        label: b.label || '',
        order: idx,
        isVisible: b.isVisible !== false,
        attentionBannerId: b.attentionBannerId || '',
        bannerType: b.bannerType || '',
        slotNumber: b.slotNumber !== undefined && b.slotNumber !== null ? Number(b.slotNumber) : null,
        isCustom: Boolean(b.isCustom),
      }));
    }

    const suffix = Date.now().toString(36);
    if (type === 'hero-carousel') {
      const slides = [];
      for (let i = 1; i <= 3; i++) {
        const dKey = `slide${i}Desktop`;
        const mKey = `slide${i}Mobile`;
        const hasDesktopFile = Boolean(req.files && req.files[dKey] && req.files[dKey][0]);
        const hasMobileFile = Boolean(req.files && req.files[mKey] && req.files[mKey][0]);
        const legacyDesktop = i === 1 && req.files && req.files.desktopImage && req.files.desktopImage[0];
        const legacyMobile = i === 1 && req.files && req.files.mobileImage && req.files.mobileImage[0];

        const desktopImg = hasDesktopFile
          ? `assets/images/banners/${req.files[dKey][0].filename}`
          : legacyDesktop
            ? `assets/images/banners/${legacyDesktop.filename}`
            : String(req.body[`${dKey}Url`] || (i === 1 ? req.body.desktopImage || '' : '')).trim();

        const mobileImg = hasMobileFile
          ? `assets/images/banners/${req.files[mKey][0].filename}`
          : legacyMobile
            ? `assets/images/banners/${legacyMobile.filename}`
            : String(req.body[`${mKey}Url`] || (i === 1 ? req.body.mobileImage || '' : '')).trim();

        if (desktopImg || mobileImg) {
          slides.push({
            slot: i,
            desktopImage: desktopImg || mobileImg,
            mobileImage: mobileImg || desktopImg,
            redirectUrl: String(req.body[`slide${i}RedirectUrl`] || (i === 1 ? redirectUrl || 'categories.html' : 'categories.html')).trim() || 'categories.html',
          });
        }
      }

      if (slides.length === 0) {
        slides.push({
          slot: 1,
          desktopImage: 'assets/images/banners/hero-1.png',
          mobileImage: 'assets/images/banners/hero-1.png',
          redirectUrl: String(redirectUrl || 'categories.html').trim() || 'categories.html',
        });
      }

      const block = {
        key: `hero-custom-${suffix}`,
        type: 'hero-carousel',
        label: String(label || 'Featured Hero Banner').trim(),
        order: settings.homepageLayout.length,
        isVisible: true,
        bannerType: 'homepage-hero',
        isCustom: true,
        customConfig: {
          slides,
          desktopImage: slides[0].desktopImage,
          mobileImage: slides[0].mobileImage,
          redirectUrl: slides[0].redirectUrl,
        },
      };
      settings.homepageLayout.push(block);
    } else {
      const cards = [1, 2, 3, 4].map((slot) => {
        const fileKey = `card${slot}Image`;
        const image = req.files && req.files[fileKey] && req.files[fileKey][0]
          ? `assets/images/banners/${req.files[fileKey][0].filename}`
          : (req.body[fileKey] || `assets/images/categories/men${((slot - 1) % 2) + 1}.png`);
        const urlInput = req.body[`card${slot}RedirectUrl`];
        return {
          slot,
          image,
          redirectUrl: urlInput ? String(urlInput).trim() : 'categories.html',
          label: String(req.body[`card${slot}Label`] || '').trim(),
        };
      });
      const block = {
        key: `promo-custom-${suffix}`,
        type: 'promo-grid',
        label: String(label || '4-Card Mini Promo Banners').trim(),
        order: settings.homepageLayout.length,
        isVisible: true,
        bannerType: 'promo-banner',
        isCustom: true,
        customConfig: { cards },
      };
      settings.homepageLayout.push(block);
    }

    await settings.save();
    const resolved = await resolveHomepageLayout(settings.homepageLayout);
    return res.status(201).json({
      success: true,
      message: 'Custom banner section added to homepage stack!',
      isCustomized: resolved.isCustomized,
      homepageLayout: resolved.layout,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/admin/homepage-layout/custom-block/:key
 * Removes a custom Hero Carousel or Promo Grid block from SiteSettings.homepageLayout
 */
router.delete('/homepage-layout/custom-block/:key', async (req, res, next) => {
  try {
    const key = String(req.params.key || '').trim();
    if (!key || key === 'hero-carousel' || key === 'promo-grid') {
      return res.status(400).json({
        success: false,
        error: 'Core homepage blocks cannot be deleted. Hide them with the visibility toggle instead.',
      });
    }

    const settings = await SiteSettings.getSingleton();
    const beforeLen = (settings.homepageLayout || []).length;
    settings.homepageLayout = (settings.homepageLayout || [])
      .filter((b) => b.key !== key)
      .map((b, i) => ({ ...(b.toObject ? b.toObject() : b), order: i }));

    if (settings.homepageLayout.length === beforeLen) {
      return res.status(404).json({ success: false, error: 'Custom block not found.' });
    }

    await settings.save();
    const resolved = await resolveHomepageLayout(settings.homepageLayout);
    return res.json({
      success: true,
      message: 'Custom section deleted.',
      isCustomized: resolved.isCustomized,
      homepageLayout: resolved.layout,
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================================================
// CART ACTIVITY & ABANDONED CHECKOUT RECOVERY ENDPOINTS
// ==========================================================================

/**
 * GET /api/admin/cart-activity
 * Returns abandoned cart and checkout drop-off activity with live KPIs and 2-hour idle threshold
 * Query params: ?filter=abandoned (default, idle 2h+), ?filter=checkout, ?filter=recent (<2h), ?filter=all
 */
router.get('/cart-activity', async (req, res, next) => {
  try {
    const filter = String(req.query.filter || 'abandoned').toLowerCase().trim();
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);

    // Live KPI Calculations
    // 1. Abandoned Carts 2h+ (active & idle for 2+ hours)
    const abandonedCount2h = await CartActivity.countDocuments({
      status: 'active',
      lastActivityAt: { $lte: twoHoursAgo },
    });

    // 2. Checkout Drop-offs (active & reached checkout stage)
    const checkoutDropoffsCount = await CartActivity.countDocuments({
      status: 'active',
      stage: 'checkout',
    });

    // 3. Active sessions under 2 hours
    const activeUnder2hCount = await CartActivity.countDocuments({
      status: 'active',
      lastActivityAt: { $gt: twoHoursAgo },
    });

    // 4. Recoverable Revenue (sum of cartTotal for active carts idle 2h+)
    const recoverableAgg = await CartActivity.aggregate([
      { $match: { status: 'active', lastActivityAt: { $lte: twoHoursAgo } } },
      { $group: { _id: null, total: { $sum: '$cartTotal' } } },
    ]);
    const recoverableValue = recoverableAgg.length > 0 ? recoverableAgg[0].total : 0;

    // Filter building
    let query = { status: 'active' };
    if (filter === 'abandoned') {
      query.lastActivityAt = { $lte: twoHoursAgo };
    } else if (filter === 'checkout') {
      query.stage = 'checkout';
    } else if (filter === 'recent' || filter === 'live') {
      query.lastActivityAt = { $gt: twoHoursAgo };
    } else if (filter === 'all') {
      query = { status: { $ne: 'converted' } };
    }

    const records = await CartActivity.find(query)
      .sort({ lastActivityAt: -1 })
      .limit(150)
      .populate('userId', 'name email phone')
      .lean();

    // Enrich items with real Product images & slugs from Product model
    const productKeys = [];
    records.forEach((rec) => {
      (rec.items || []).forEach((it) => {
        if (it.productId) productKeys.push(it.productId);
        if (it.slug) productKeys.push(it.slug);
        if (it.title) productKeys.push(it.title);
      });
    });

    const validObjectIds = productKeys.filter((k) => mongoose.Types.ObjectId.isValid(k));
    const nonObjectIds = productKeys.filter((k) => typeof k === 'string' && !mongoose.Types.ObjectId.isValid(k));

    const matchedProducts = await Product.find({
      $or: [
        { _id: { $in: validObjectIds } },
        { slug: { $in: nonObjectIds } },
        { name: { $in: nonObjectIds } },
      ],
    })
      .select('name slug images category')
      .lean();

    const productMap = new Map();
    matchedProducts.forEach((p) => {
      productMap.set(String(p._id), p);
      if (p.slug) productMap.set(p.slug.toLowerCase(), p);
      if (p.name) productMap.set(p.name.toLowerCase(), p);
    });

    records.forEach((rec) => {
      (rec.items || []).forEach((it) => {
        const prod =
          (it.productId && productMap.get(String(it.productId))) ||
          (it.productId && productMap.get(String(it.productId).toLowerCase())) ||
          (it.slug && productMap.get(String(it.slug).toLowerCase())) ||
          (it.title && productMap.get(String(it.title).toLowerCase()));

        if (prod) {
          it.productId = {
            _id: prod._id,
            name: prod.name,
            slug: prod.slug,
            images: prod.images || [],
          };
          if (Array.isArray(prod.images) && prod.images.length > 0 && prod.images[0]) {
            it.image = prod.images[0];
          }
        }
      });
    });

    res.json({
      success: true,
      count: records.length,
      filter,
      kpis: {
        abandonedCount2h,
        checkoutDropoffsCount,
        recoverableValue,
        activeUnder2hCount,
      },
      data: records,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/admin/cart-activity/:id
 * Dismiss or delete a cart activity session
 */
router.delete('/cart-activity/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid cart activity ID.',
      });
    }

    const deleted = await CartActivity.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        error: 'Cart activity record not found.',
      });
    }

    res.json({
      success: true,
      message: 'Cart activity session dismissed successfully.',
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/admin/users
 * Directory of customer accounts with aggregated order, spend, and cart intelligence
 */
router.get('/users', async (req, res, next) => {
  try {
    if (mongoose.connection.name !== 'hype-ecommerce') {
      return res.status(500).json({
        success: false,
        error: 'Active database is not hype-ecommerce.',
      });
    }

    const { tab, search, role } = req.query;

    // Build base query
    let userQuery = {};
    if (tab === 'admins' || role === 'admin') {
      userQuery.role = 'admin';
    } else if (req.query.includeAdmins === 'true') {
      // include all
    } else {
      userQuery.role = { $ne: 'admin' };
    }

    const rawUsers = await User.find(userQuery)
      .select('-passwordHash')
      .populate({ path: 'wishlist', select: 'title name price images slug' })
      .sort({ createdAt: -1 })
      .lean();

    // Fetch all orders and cart activities to aggregate metrics efficiently
    const userEmails = rawUsers.map((u) => (u.email || '').toLowerCase());
    const userIds = rawUsers.map((u) => u._id);

    const [allOrders, allCarts] = await Promise.all([
      Order.find({
        $or: [{ userId: { $in: userIds } }, { 'customer.email': { $in: userEmails } }],
      })
        .sort({ createdAt: -1 })
        .lean(),
      CartActivity.find({
        $or: [{ userId: { $in: userIds } }, { 'customer.email': { $in: userEmails } }],
      })
        .sort({ lastActivityAt: -1 })
        .lean(),
    ]);

    // Group orders and carts by user
    const ordersByUser = new Map();
    const cartsByUser = new Map();

    for (const ord of allOrders) {
      const uKeyId = ord.userId ? String(ord.userId) : null;
      const uKeyEmail = ord.customer?.email ? ord.customer.email.toLowerCase() : null;

      if (uKeyId) {
        if (!ordersByUser.has(uKeyId)) ordersByUser.set(uKeyId, []);
        ordersByUser.get(uKeyId).push(ord);
      }
      if (uKeyEmail) {
        if (!ordersByUser.has(uKeyEmail)) ordersByUser.set(uKeyEmail, []);
        ordersByUser.get(uKeyEmail).push(ord);
      }
    }

    for (const cart of allCarts) {
      const cKeyId = cart.userId ? String(cart.userId) : null;
      const cKeyEmail = cart.customer?.email ? cart.customer.email.toLowerCase() : null;

      if (cKeyId && !cartsByUser.has(cKeyId)) cartsByUser.set(cKeyId, cart);
      if (cKeyEmail && !cartsByUser.has(cKeyEmail)) cartsByUser.set(cKeyEmail, cart);
    }

    // Enrich users
    const enrichedUsers = rawUsers.map((user) => {
      const uidStr = String(user._id);
      const emailLower = user.email ? user.email.toLowerCase() : '';

      // Merge orders by ID or email, deduping by orderNumber
      const ords = [];
      const seenOrders = new Set();

      const candidateOrders = [
        ...(ordersByUser.get(uidStr) || []),
        ...(ordersByUser.get(emailLower) || []),
      ];

      for (const o of candidateOrders) {
        const oNum = o.orderNumber || String(o._id);
        if (!seenOrders.has(oNum)) {
          seenOrders.add(oNum);
          ords.push(o);
        }
      }

      // Sort by newest
      ords.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      const nonCancelled = ords.filter((o) => o.status !== 'cancelled');
      const totalSpend = nonCancelled.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
      const ordersCount = ords.length;
      const lastOrderDate = ords[0]?.createdAt || null;

      const latestCart = cartsByUser.get(uidStr) || cartsByUser.get(emailLower) || null;

      // Determine phone
      let rawPhone = user.phone || '';
      if (!rawPhone && ords[0]?.customer?.phone) rawPhone = ords[0].customer.phone;
      if (!rawPhone && latestCart?.customer?.phone) rawPhone = latestCart.customer.phone;
      const cleanPhone = String(rawPhone).replace(/\D/g, '').slice(-10);

      // Determine location
      let primaryCity = '';
      let primaryState = '';
      let primaryPincode = '';

      if (Array.isArray(user.addresses) && user.addresses.length > 0) {
        const defAddr = user.addresses.find((a) => a.isDefault) || user.addresses[0];
        primaryCity = defAddr.city || '';
        primaryState = defAddr.state || '';
        primaryPincode = defAddr.pincode || '';
      } else if (ords[0]?.shippingAddress) {
        primaryCity = ords[0].shippingAddress.city || '';
        primaryState = ords[0].shippingAddress.state || '';
        primaryPincode = ords[0].shippingAddress.pincode || '';
      } else if (latestCart?.shippingAddress) {
        primaryCity = latestCart.shippingAddress.city || '';
        primaryState = latestCart.shippingAddress.state || '';
        primaryPincode = latestCart.shippingAddress.pincode || '';
      }

      const locationStr = [primaryCity, primaryState].filter(Boolean).join(', ') || '—';

      // Auth badge
      const isGoogleAuth = Boolean(user.googleId);
      const authBadge = isGoogleAuth
        ? 'Google'
        : (user.passwordHash ? 'Email' : 'Checkout Guest');

      return {
        _id: user._id,
        name: user.name || 'Anonymous Shopper',
        email: user.email,
        phone: cleanPhone.length === 10 ? `+91 ${cleanPhone}` : rawPhone || '',
        cleanPhone: cleanPhone.length === 10 ? cleanPhone : '',
        avatar: user.avatar || '',
        role: user.role || 'customer',
        isGoogleAuth,
        authBadge,
        isBlocked: Boolean(user.isBlocked),
        blockedAt: user.blockedAt || null,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        ordersCount,
        totalSpend,
        lastOrderDate,
        location: locationStr,
        primaryCity,
        primaryState,
        primaryPincode,
        addressesCount: (user.addresses || []).length,
        addresses: user.addresses || [],
        wishlistCount: (user.wishlist || []).length,
        wishlist: user.wishlist || [],
        activeCart: latestCart
          ? {
            _id: latestCart._id,
            stage: latestCart.stage,
            cartTotal: latestCart.cartTotal,
            itemsCount: (latestCart.items || []).length,
            lastActivityAt: latestCart.lastActivityAt,
          }
          : null,
      };
    });

    // Compute Global KPIs across customers (role !== 'admin')
    const customerEnriched = enrichedUsers.filter((u) => u.role !== 'admin');
    const totalCustomers = customerEnriched.length;
    const repeatBuyers = customerEnriched.filter((u) => u.ordersCount >= 2).length;
    const totalCustomerRevenue = customerEnriched.reduce((sum, u) => sum + (u.totalSpend || 0), 0);

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const newThisMonth = customerEnriched.filter(
      (u) => new Date(u.createdAt) >= startOfMonth
    ).length;

    // Filter by tab if requested
    let resultUsers = enrichedUsers;
    if (tab === 'repeat') {
      resultUsers = enrichedUsers.filter((u) => u.ordersCount >= 2);
    } else if (tab === 'address') {
      resultUsers = enrichedUsers.filter(
        (u) => (u.addresses && u.addresses.length > 0) || (u.primaryCity && u.primaryCity !== '')
      );
    } else if (tab === 'admins') {
      resultUsers = enrichedUsers.filter((u) => u.role === 'admin');
    } else if (tab === 'blocked') {
      resultUsers = enrichedUsers.filter((u) => u.isBlocked);
    } else if (tab === 'all') {
      resultUsers = enrichedUsers.filter((u) => u.role !== 'admin');
    }

    // Filter by search query if provided on backend
    if (search && search.trim()) {
      const q = search.toLowerCase().trim();
      resultUsers = resultUsers.filter((u) => {
        return (
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.phone.includes(q) ||
          u.primaryCity.toLowerCase().includes(q) ||
          u.primaryPincode.includes(q)
        );
      });
    }

    res.json({
      success: true,
      count: resultUsers.length,
      tab: tab || 'all',
      kpis: {
        totalCustomers,
        repeatBuyers,
        totalCustomerRevenue,
        newThisMonth,
      },
      data: resultUsers,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/admin/users/:id
 * Full customer intelligence dossier including complete profile, orders, addresses, wishlist, and cart history
 */
router.get('/users/:id', async (req, res, next) => {
  try {
    if (mongoose.connection.name !== 'hype-ecommerce') {
      return res.status(500).json({
        success: false,
        error: 'Active database is not hype-ecommerce.',
      });
    }

    const { id } = req.params;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid user ID format.',
      });
    }

    const user = await User.findById(id)
      .select('-passwordHash')
      .populate({ path: 'wishlist', select: 'title name price images slug category mrp' })
      .lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'Customer record not found.',
      });
    }

    const emailLower = user.email ? user.email.toLowerCase() : '';

    // Fetch all user orders
    const orders = await Order.find({
      $or: [{ userId: user._id }, { 'customer.email': emailLower }],
    })
      .sort({ createdAt: -1 })
      .lean();

    // Fetch cart activities
    const cartActivities = await CartActivity.find({
      $or: [{ userId: user._id }, { 'customer.email': emailLower }],
    })
      .sort({ lastActivityAt: -1 })
      .limit(5)
      .lean();

    // Enrich cart activities with product images if needed
    for (const ca of cartActivities) {
      if (Array.isArray(ca.items)) {
        for (const it of ca.items) {
          if (!it.image && it.productId) {
            const prod = await Product.findById(it.productId).select('images').lean();
            if (prod && Array.isArray(prod.images) && prod.images[0]) {
              it.image = prod.images[0];
            }
          }
        }
      }
    }

    // Combine addresses from user.addresses + unique shippingAddress from orders
    const combinedAddresses = [];
    const seenAddressKeys = new Set();

    if (Array.isArray(user.addresses)) {
      for (const a of user.addresses) {
        const key = `${(a.line1 || '').trim()}_${(a.pincode || '').trim()}`.toLowerCase();
        if (key && !seenAddressKeys.has(key)) {
          seenAddressKeys.add(key);
          combinedAddresses.push({
            label: a.label || 'Saved Address',
            fullName: user.name,
            phone: user.phone,
            line1: a.line1 || '',
            line2: a.line2 || '',
            city: a.city || '',
            state: a.state || '',
            pincode: a.pincode || '',
            country: a.country || 'India',
            isDefault: a.isDefault || false,
            source: 'profile',
          });
        }
      }
    }

    for (const ord of orders) {
      const sa = ord.shippingAddress;
      if (sa && (sa.line1 || sa.city)) {
        const key = `${(sa.line1 || '').trim()}_${(sa.pincode || '').trim()}`.toLowerCase();
        if (key && !seenAddressKeys.has(key)) {
          seenAddressKeys.add(key);
          combinedAddresses.push({
            label: `Order #${ord.orderNumber}`,
            fullName: ord.customer?.name || user.name,
            phone: ord.customer?.phone || user.phone,
            line1: sa.line1 || '',
            line2: sa.line2 || '',
            city: sa.city || '',
            state: sa.state || '',
            pincode: sa.pincode || '',
            country: sa.country || 'India',
            isDefault: false,
            source: 'order',
          });
        }
      }
    }

    // Financial & order metrics
    const nonCancelled = orders.filter((o) => o.status !== 'cancelled');
    const totalOrders = orders.length;
    const completedOrdersCount = nonCancelled.length;
    const totalSpend = nonCancelled.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    const aov = completedOrdersCount > 0 ? Math.round(totalSpend / completedOrdersCount) : 0;

    let rawPhone = user.phone || '';
    if (!rawPhone && orders[0]?.customer?.phone) rawPhone = orders[0].customer.phone;
    if (!rawPhone && cartActivities[0]?.customer?.phone) rawPhone = cartActivities[0].customer.phone;
    const cleanPhone = String(rawPhone).replace(/\D/g, '').slice(-10);

    const isGoogleAuth = Boolean(user.googleId);
    const authBadge = isGoogleAuth
      ? 'Google'
      : (user.passwordHash ? 'Email' : 'Checkout Guest');

    res.json({
      success: true,
      data: {
        user: {
          ...user,
          phone: cleanPhone.length === 10 ? `+91 ${cleanPhone}` : rawPhone || '',
          cleanPhone: cleanPhone.length === 10 ? cleanPhone : '',
          authBadge,
          isGoogleAuth,
          isBlocked: Boolean(user.isBlocked),
          blockedAt: user.blockedAt || null,
        },
        orders,
        cartActivity: cartActivities[0] || null,
        allCartActivities: cartActivities,
        allAddresses: combinedAddresses,
        metrics: {
          totalOrders,
          completedOrdersCount,
          totalSpend,
          aov,
          lastOrderDate: orders[0]?.createdAt || null,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /api/admin/users/:id/block
 * Toggle customer account suspension (block / unblock)
 */
router.patch('/users/:id/block', async (req, res, next) => {
  try {
    if (mongoose.connection.name !== 'hype-ecommerce') {
      return res.status(500).json({
        success: false,
        error: 'Active database is not hype-ecommerce.',
      });
    }

    const { id } = req.params;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid user ID.',
      });
    }

    // Prevent active super admin from blocking themselves
    if (String(req.user._id) === String(id)) {
      return res.status(400).json({
        success: false,
        error: 'You cannot block your own administrator account.',
      });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found.',
      });
    }

    user.isBlocked = !user.isBlocked;
    user.blockedAt = user.isBlocked ? new Date() : null;
    await user.save();

    res.json({
      success: true,
      message: user.isBlocked ? 'User account has been suspended.' : 'User account access has been restored.',
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        isBlocked: user.isBlocked,
        blockedAt: user.blockedAt,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/admin/users/:id
 * Permanently delete customer account and associated cart sessions
 */
router.delete('/users/:id', async (req, res, next) => {
  try {
    if (mongoose.connection.name !== 'hype-ecommerce') {
      return res.status(500).json({
        success: false,
        error: 'Active database is not hype-ecommerce.',
      });
    }

    const { id } = req.params;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid user ID.',
      });
    }

    // Prevent active super admin from deleting themselves
    if (String(req.user._id) === String(id)) {
      return res.status(400).json({
        success: false,
        error: 'You cannot delete your own administrator account.',
      });
    }

    const user = await User.findByIdAndDelete(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found.',
      });
    }

    // Clean up active cart sessions
    await CartActivity.deleteMany({
      $or: [{ userId: id }, { 'customer.email': (user.email || '').toLowerCase() }],
    });

    res.json({
      success: true,
      message: 'User account and associated session data permanently deleted.',
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/admin/inquiries
 * Returns newsletter subscribers stream with live customer telemetry & KPIs
 */
router.get('/inquiries', async (req, res, next) => {
  try {
    const { filter = 'all', search = '', limit = 500 } = req.query;

    let query = { type: 'newsletter' };

    // Filter pills: 'all' | 'registered' | 'guest' | 'unread'
    if (filter === 'registered') {
      query.isRegisteredUser = true;
    } else if (filter === 'guest') {
      query.isRegisteredUser = false;
    } else if (filter === 'unread' || filter === 'new') {
      query.status = { $in: ['unread', 'new'] };
    }

    // Live search by name, email, phone, city, state
    if (search && search.trim() !== '') {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [
        { name: regex },
        { email: regex },
        { phone: regex },
        { 'savedAddress.city': regex },
        { 'savedAddress.state': regex },
      ];
    }

    const inquiries = await Inquiry.find(query).sort({ createdAt: -1 }).limit(parseInt(limit, 10)).lean();

    // Dynamically calculate live KPIs across ALL newsletter subscribers in hype-ecommerce
    const allNewsletter = await Inquiry.find({ type: 'newsletter' }).lean();
    const totalSubscribers = allNewsletter.length;
    const registeredCustomers = allNewsletter.filter(i => i.isRegisteredUser === true).length;
    const guestSubscribers = allNewsletter.filter(i => i.isRegisteredUser !== true).length;
    const unreadCount = allNewsletter.filter(i => i.status === 'unread' || i.status === 'new').length;

    res.json({
      success: true,
      count: inquiries.length,
      kpis: {
        totalSubscribers,
        registeredCustomers,
        guestSubscribers,
        unreadCount,
        totalEntries: totalSubscribers,
        newsletterSignups: totalSubscribers,
        contactMessages: 0,
      },
      inquiries,
      subscribers: inquiries,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /api/admin/inquiries/:id/status
 * Update status of customer newsletter subscriber / inquiry
 */
router.patch('/inquiries/:id/status', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const validStatuses = ['unread', 'read', 'new', 'reviewed', 'in_progress', 'resolved'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, error: 'Invalid subscriber status.' });
    }
    const inquiry = await Inquiry.findByIdAndUpdate(id, { status }, { new: true });
    if (!inquiry) return res.status(404).json({ success: false, error: 'Subscriber not found.' });
    res.json({ success: true, inquiry });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/admin/inquiries/:id
 * Delete a customer inquiry or subscriber entry
 */
router.delete('/inquiries/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const inquiry = await Inquiry.findByIdAndDelete(id);
    if (!inquiry) return res.status(404).json({ success: false, error: 'Inquiry not found.' });
    res.json({ success: true, message: 'Inquiry deleted successfully.' });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/admin/subscribers
 * List newsletter subscribers
 */
router.get('/subscribers', async (req, res, next) => {
  try {
    const subscribers = await Subscriber.find().sort({ subscribedAt: -1 }).lean();
    res.json({ success: true, count: subscribers.length, subscribers });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// SUB-ADMINS MANAGEMENT (Superadmin only)
// ============================================================================
router.get('/subadmins', async (req, res) => {
  try {
    const subadmins = await Admin.find({ role: 'subadmin' })
      .select('-password')
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ success: true, subadmins });
  } catch (err) {
    console.error('[Subadmins GET Error]:', err);
    return res.status(500).json({ success: false, error: 'Failed to load sub-admins.' });
  }
});

router.post('/subadmins', async (req, res) => {
  try {
    const { email, password, permissions } = req.body;
    if (!email || !password || password.length < 6) {
      return res.status(400).json({
        success: false,
        error: 'Valid email and password (min 6 characters) are required.',
      });
    }

    const cleanEmail = email.toLowerCase().trim();
    const existingAdmin = await Admin.findOne({ email: cleanEmail });
    if (existingAdmin) {
      return res.status(400).json({ success: false, message: 'Admin with this email already exists' });
    }

    const validPermissions = Array.isArray(permissions)
      ? permissions.filter((p) => ALL_ADMIN_SECTIONS.includes(p))
      : [];

    // Ensure a matching User document exists with role 'admin' so protectAdmin JWT works seamlessly
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);
    let userDoc = await User.findOne({ email: cleanEmail });
    if (!userDoc) {
      userDoc = await User.create({
        name: cleanEmail.split('@')[0],
        email: cleanEmail,
        passwordHash,
        role: 'admin',
        isActive: true,
      });
    } else {
      userDoc.role = 'admin';
      userDoc.isActive = true;
      userDoc.passwordHash = passwordHash;
      await userDoc.save();
    }

    const subadmin = await Admin.create({
      email: cleanEmail,
      password,
      role: 'subadmin',
      permissions: validPermissions,
      isActive: true,
    });

    return res.status(201).json({
      success: true,
      subadmin: {
        _id: subadmin._id,
        email: subadmin.email,
        role: subadmin.role,
        permissions: subadmin.permissions,
        isActive: subadmin.isActive,
        createdAt: subadmin.createdAt,
      },
    });
  } catch (err) {
    console.error('[Subadmins POST Error]:', err);
    return res.status(500).json({ success: false, message: err.message, error: err.message });
  }
});

router.put('/subadmins/:id', async (req, res) => {
  try {
    const { permissions, password, isActive } = req.body;
    const subadmin = await Admin.findOne({ _id: req.params.id, role: 'subadmin' });
    if (!subadmin) {
      return res.status(404).json({ success: false, error: 'Sub-admin not found.' });
    }

    if (Array.isArray(permissions)) {
      subadmin.permissions = permissions.filter((p) => ALL_ADMIN_SECTIONS.includes(p));
    }
    if (typeof isActive === 'boolean') {
      subadmin.isActive = isActive;
    }
    if (password && password.length >= 6) {
      subadmin.password = password;
      const userDoc = await User.findOne({ email: subadmin.email });
      if (userDoc) {
        const salt = await bcrypt.genSalt(10);
        userDoc.passwordHash = await bcrypt.hash(password, salt);
        await userDoc.save();
      }
    }

    await subadmin.save();
    return res.json({
      success: true,
      subadmin: {
        _id: subadmin._id,
        email: subadmin.email,
        role: subadmin.role,
        permissions: subadmin.permissions,
        isActive: subadmin.isActive,
      },
    });
  } catch (err) {
    console.error('[Subadmins PUT Error]:', err);
    return res.status(500).json({ success: false, error: 'Failed to update sub-admin.' });
  }
});

router.delete('/subadmins/:id', async (req, res) => {
  try {
    const subadmin = await Admin.findOneAndDelete({ _id: req.params.id, role: 'subadmin' });
    if (!subadmin) {
      return res.status(404).json({ success: false, error: 'Sub-admin not found.' });
    }
    await User.findOneAndDelete({ email: subadmin.email, role: 'admin' });
    return res.json({ success: true, message: 'Sub-admin deleted.' });
  } catch (err) {
    console.error('[Subadmins DELETE Error]:', err);
    return res.status(500).json({ success: false, error: 'Failed to delete sub-admin.' });
  }
});

// ============================================================================
// SITE SETTINGS (Social Links & Homepage SEO)
// ============================================================================
router.get('/settings', async (req, res) => {
  try {
    const settings = await SiteSettings.getSingleton();
    return res.json({
      success: true,
      socialLinks: settings.socialLinks || { instagram: '', facebook: '', tiktok: '', youtube: '' },
      homepageSeo: settings.homepageSeo || { title: '', metaDescription: '' },
      invoiceConfig: settings.invoiceConfig || {},
    });
  } catch (err) {
    console.error('[Admin Settings GET Error]:', err);
    return res.status(500).json({ success: false, error: 'Failed to load settings.' });
  }
});

router.put('/settings', async (req, res) => {
  try {
    const { socialLinks, homepageSeo, invoiceConfig } = req.body;
    const settings = await SiteSettings.getSingleton();

    if (socialLinks && typeof socialLinks === 'object') {
      settings.socialLinks = {
        instagram: String(socialLinks.instagram || '').trim(),
        facebook: String(socialLinks.facebook || '').trim(),
        tiktok: String(socialLinks.tiktok || '').trim(),
        youtube: String(socialLinks.youtube || '').trim(),
      };
    }

    if (homepageSeo && typeof homepageSeo === 'object') {
      settings.homepageSeo = {
        title: String(homepageSeo.title || '').trim(),
        metaDescription: String(homepageSeo.metaDescription || '').trim(),
      };
    }

    if (invoiceConfig && typeof invoiceConfig === 'object') {
      settings.invoiceConfig = {
        brandSubtitle: String(invoiceConfig.brandSubtitle || 'STREETWEAR & LUXURY APPAREL').trim(),
        supplierAddress: String(invoiceConfig.supplierAddress || '').trim(),
        supplierPhone: String(invoiceConfig.supplierPhone || '').trim(),
        supplierGstin: String(invoiceConfig.supplierGstin || '').trim().toUpperCase(),
        defaultHsn: String(invoiceConfig.defaultHsn || '61091000').trim(),
        bankName: String(invoiceConfig.bankName || '').trim(),
        bankAccountName: String(invoiceConfig.bankAccountName || '').trim(),
        bankAccountNo: String(invoiceConfig.bankAccountNo || '').trim(),
        bankIfsc: String(invoiceConfig.bankIfsc || '').trim().toUpperCase(),
        bankBranch: String(invoiceConfig.bankBranch || '').trim(),
        signatoryName: String(invoiceConfig.signatoryName || 'Authorized Signatory').trim(),
      };
    }

    await settings.save();
    return res.json({
      success: true,
      socialLinks: settings.socialLinks,
      homepageSeo: settings.homepageSeo,
      invoiceConfig: settings.invoiceConfig,
    });
  } catch (err) {
    console.error('[Admin Settings PUT Error]:', err);
    return res.status(500).json({ success: false, error: 'Failed to save settings.' });
  }
});

// ============================================================================
// ADMIN REVIEWS MODERATION ROUTES
// ============================================================================

/**
 * GET /api/admin/reviews
 * Lists all product reviews (visible & hidden), filterable by status or search
 */
router.get('/reviews', async (req, res) => {
  try {
    const status = String((req.query && req.query.status) || 'all').toLowerCase().trim();
    const search = String((req.query && req.query.search) || '').trim();

    const baseQuery = {};
    if (status === 'visible') baseQuery.isHidden = { $ne: true };
    else if (status === 'hidden') baseQuery.isHidden = true;

    const allReviews = await Review.find(baseQuery)
      .populate('productId', 'name slug images price')
      .sort({ createdAt: -1 })
      .lean();

    let filtered = allReviews;
    if (search) {
      const q = search.toLowerCase();
      filtered = allReviews.filter((r) => {
        const prodName = r.productId && r.productId.name ? String(r.productId.name).toLowerCase() : '';
        const prodSlug = (r.productId && r.productId.slug ? r.productId.slug : r.productSlug || '').toLowerCase();
        return (
          (r.userName && r.userName.toLowerCase().includes(q)) ||
          (r.userEmail && r.userEmail.toLowerCase().includes(q)) ||
          (r.comment && r.comment.toLowerCase().includes(q)) ||
          prodName.includes(q) ||
          prodSlug.includes(q)
        );
      });
    }

    // Compute overall moderation KPIs across all reviews in DB
    const allForStats = status === 'all' && !search
      ? allReviews
      : await Review.find().select('isHidden rating').lean();

    const total = allForStats.length;
    const hiddenCount = allForStats.filter((r) => r.isHidden === true).length;
    const visibleCount = total - hiddenCount;
    const visibleRatingSum = allForStats
      .filter((r) => r.isHidden !== true)
      .reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
    const averageRating = visibleCount > 0 ? Number((visibleRatingSum / visibleCount).toFixed(1)) : 0;

    return res.json({
      success: true,
      count: filtered.length,
      stats: {
        total,
        visible: visibleCount,
        hidden: hiddenCount,
        averageRating,
      },
      reviews: filtered.map((r) => ({
        _id: r._id,
        productId: r.productId && r.productId._id ? r.productId._id : r.productId,
        productName: (r.productId && r.productId.name) || r.productSlug || 'Deleted Product',
        productSlug: (r.productId && r.productId.slug) || r.productSlug || '',
        productImage: (r.productId && Array.isArray(r.productId.images) && r.productId.images[0]) || 'assets/images/logo.png',
        userId: r.userId,
        userName: r.userName || 'Customer',
        userEmail: r.userEmail || '',
        rating: Number(r.rating) || 5,
        comment: r.comment || '',
        isHidden: Boolean(r.isHidden),
        createdAt: r.createdAt,
      })),
    });
  } catch (err) {
    console.error('[Admin Reviews GET Error]:', err);
    return res.status(500).json({ success: false, error: 'Failed to load reviews.' });
  }
});

/**
 * PATCH /api/admin/reviews/:id/visibility
 * Toggles or sets isHidden on a review and updates live product rating stats
 */
router.patch('/reviews/:id/visibility', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, error: 'Invalid review ID.' });
    }

    const review = await Review.findById(id);
    if (!review) {
      return res.status(404).json({ success: false, error: 'Review not found.' });
    }

    if (req.body && typeof req.body.isHidden === 'boolean') {
      review.isHidden = req.body.isHidden;
    } else {
      review.isHidden = !review.isHidden;
    }

    await review.save();
    await Review.computeProductStats(review.productId);

    return res.json({
      success: true,
      message: review.isHidden ? 'Review hidden from storefront.' : 'Review is now visible on storefront.',
      review,
    });
  } catch (err) {
    console.error('[Admin Review Visibility Error]:', err);
    return res.status(500).json({ success: false, error: 'Failed to update review visibility.' });
  }
});

/**
 * DELETE /api/admin/reviews/:id
 * Permanently deletes a review and updates live product rating stats
 */
router.delete('/reviews/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, error: 'Invalid review ID.' });
    }

    const review = await Review.findById(id);
    if (!review) {
      return res.status(404).json({ success: false, error: 'Review not found.' });
    }

    const productId = review.productId;
    await review.deleteOne();
    await Review.computeProductStats(productId);

    return res.json({
      success: true,
      message: 'Review permanently deleted.',
    });
  } catch (err) {
    console.error('[Admin Review Delete Error]:', err);
    return res.status(500).json({ success: false, error: 'Failed to delete review.' });
  }
});

// Router-level upload & validation error handler (always returns clean JSON)
router.use((err, req, res, next) => {
  if (!err) return next();
  const isSizeErr = err.code === 'LIMIT_FILE_SIZE';
  const status = err.status || (isSizeErr ? 413 : (err.name === 'MulterError' || /image/i.test(err.message) ? 400 : 500));
  const msg = isSizeErr ? 'Image file is too large (max limit exceeded).' : (err.message || 'Admin request failed.');
  return res.status(status).json({
    success: false,
    message: msg,
    error: msg,
  });
});

module.exports = router;
