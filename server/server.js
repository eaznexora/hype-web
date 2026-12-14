const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const morgan = require('morgan');
const dns = require('dns');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Configure reliable DNS servers for MongoDB Atlas SRV resolution on Windows
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (_) {}

require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config();

const catalogRoutes = require('./routes/catalog');
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const orderRoutes = require('./routes/orders');
const cartActivityRoutes = require('./routes/cartActivity');
const publicRoutes = require('./routes/public');
const Product = require('./models/Product');

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI;

// CORS Configuration: Allows any localhost or 127.0.0.1 port (e.g., Live Server on :5500, :8000, :3000),
// file:// origin ('null'), as well as production FRONTEND_URL and allowed domains
const defaultAllowedDomains = [
  'https://eazprints.in',
  'https://www.eazprints.in',
  'https://horologeroyale.com',
  'https://www.horologeroyale.com'
];
const envOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(',').map((u) => u.trim())
  : [];
const allowedOrigins = Array.from(new Set([...defaultAllowedDomains, ...envOrigins]));

const corsOptions = {
  origin: function (origin, callback) {
    // Allow non-browser requests, server-to-server, curl, or local file:// protocol
    if (!origin || origin === 'null') {
      return callback(null, true);
    }

    // Allow any localhost or 127.0.0.1 port (e.g., http://localhost:5500, http://127.0.0.1:8000)
    const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    if (isLocalhost) {
      return callback(null, true);
    }

    // Allow configured production URLs or wildcard
    if (allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
      return callback(null, true);
    }

    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
};

// Middleware
app.use(cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

// Lightweight gzip compression for /api/* JSON responses > 1KB
app.use('/api', (req, res, next) => {
  const acceptEncoding = req.headers['accept-encoding'] || '';
  if (!acceptEncoding.includes('gzip')) return next();

  const origJson = res.json.bind(res);
  res.json = (body) => {
    const jsonStr = JSON.stringify(body);
    if (jsonStr.length <= 1024) {
      return origJson(body);
    }
    const compressed = zlib.gzipSync(Buffer.from(jsonStr, 'utf8'));
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Vary', 'Accept-Encoding');
    return res.send(compressed);
  };
  next();
});

// Static Assets Serving (Products, Banners, Categories)
app.use('/assets', express.static(path.join(__dirname, '../assets')));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Health Check Endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    database: mongoose.connection.name,
    connectionState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/cart-activity', cartActivityRoutes);
app.use('/api', catalogRoutes);
app.use('/api', publicRoutes);

// Server-Side Open Graph / Social Link Preview Injection for shared PDP links
// Crawlers (WhatsApp, Instagram, Telegram, iMessage, X) do not run client JS, so we inject
// product OG meta tags into products.html / pages/products.html before express.static serves them.
const pdpTemplateCache = new Map();

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function encodeUrlSegmentSafe(seg) {
  let decoded = seg;
  try {
    decoded = decodeURIComponent(seg);
  } catch (_) {}
  return encodeURIComponent(decoded).replace(/'/g, '%27').replace(/"/g, '%22');
}

function resolveAbsoluteOgImageUrl(rawImg, baseUrl) {
  const cleanBase = String(baseUrl || 'https://horologeroyale.com/hype').replace(/\/+$/, '');
  const fallbackUrl = `${cleanBase}/assets/images/logo.png`;
  let raw = '';
  if (typeof rawImg === 'string') raw = rawImg.trim();
  else if (rawImg && typeof rawImg === 'object' && rawImg.url) raw = String(rawImg.url).trim();
  if (!raw) return fallbackUrl;

  if (/^https?:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      u.pathname = u.pathname
        .split('/')
        .map((seg) => (seg ? encodeUrlSegmentSafe(seg) : ''))
        .join('/');
      if (u.hostname.includes('horologeroyale.com')) u.protocol = 'https:';
      return u.toString();
    } catch (_) {
      return raw.replace(/ /g, '%20').replace(/'/g, '%27').replace(/"/g, '%22');
    }
  }

  let cleaned = raw.replace(/^(\.\.\/|\.\/)+/, '').replace(/^\/+/, '');
  if (cleaned.startsWith('hype/')) {
    cleaned = cleaned.slice('hype/'.length);
  }
  if (!cleaned) return fallbackUrl;

  const encodedPath = cleaned
    .split('/')
    .filter(Boolean)
    .map(encodeUrlSegmentSafe)
    .join('/');

  return `${cleanBase}/${encodedPath}`;
}

function injectPdpOgTags(htmlTemplate, product, reqPath, baseUrl) {
  const cleanBase = String(baseUrl || 'https://horologeroyale.com/hype').replace(/\/+$/, '');
  const slugVal = String((product && product.slug) || '').trim();
  const pageRelPath = String(reqPath || '').includes('/pages/') ? 'pages/products.html' : 'products.html';
  const shareUrl = slugVal
    ? `${cleanBase}/${pageRelPath}?slug=${encodeURIComponent(slugVal)}`
    : `${cleanBase}/${pageRelPath}`;

  const rawPrimaryImg =
    (product.seo && product.seo.ogImage) ||
    (Array.isArray(product.images) && product.images.length > 0 ? product.images[0] : '') ||
    product.image ||
    (Array.isArray(product.variants) && product.variants[0] && Array.isArray(product.variants[0].images) ? product.variants[0].images[0] : '');

  const ogImageUrl = resolveAbsoluteOgImageUrl(rawPrimaryImg, cleanBase);
  const productName = String(product.name || 'HYPE Product').trim();
  const titleText = (product.seo && product.seo.metaTitle && product.seo.metaTitle.trim())
    ? product.seo.metaTitle.trim()
    : `${productName} | HYPE`;

  const priceNum = Number(product.price);
  const priceLabel = Number.isFinite(priceNum) && priceNum > 0
    ? `₹${priceNum.toLocaleString('en-IN')}`
    : '';
  const rawDesc = String((product.seo && product.seo.metaDescription) || product.description || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const fallbackDesc = priceLabel
    ? `Shop ${productName} at HYPE — ${priceLabel}. Wear Your Own Hype.`
    : `Shop ${productName} at HYPE — Wear Your Own Hype.`;
  let descText = rawDesc
    ? (priceLabel && !(product.seo && product.seo.metaDescription) ? `${priceLabel} — ${rawDesc}` : rawDesc)
    : fallbackDesc;
  if (descText.length > 180) {
    descText = `${descText.slice(0, 177).trim()}...`;
  }

  const ogBlock = [
    `<title>${escapeHtmlAttr(titleText)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(descText)}">`,
    `<meta property="og:site_name" content="HYPE">`,
    `<meta property="og:type" content="product">`,
    `<meta property="og:title" content="${escapeHtmlAttr(titleText)}">`,
    `<meta property="og:description" content="${escapeHtmlAttr(descText)}">`,
    `<meta property="og:url" content="${escapeHtmlAttr(shareUrl)}">`,
    `<meta property="og:image" content="${escapeHtmlAttr(ogImageUrl)}">`,
    `<meta property="og:image:secure_url" content="${escapeHtmlAttr(ogImageUrl)}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="1200">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(titleText)}">`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(descText)}">`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(ogImageUrl)}">`
  ].join('\n    ');

  let out = htmlTemplate
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+(?:name|property)=["'](?:description|og:[^"']+|twitter:[^"']+)["'][^>]*>\s*/gi, '');

  if (/<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, `    ${ogBlock}\n</head>`);
  } else {
    out = `${ogBlock}\n${out}`;
  }
  return out;
}

async function handlePdpOpenGraph(req, res, next) {
  try {
    const slug = String((req.query && req.query.slug) || '').trim();
    if (!slug || mongoose.connection.readyState !== 1) {
      return next();
    }

    const slugLower = slug.toLowerCase();
    const filter = mongoose.Types.ObjectId.isValid(slug)
      ? { $or: [{ slug: slugLower }, { _id: slug }], isActive: { $ne: false }, isVisible: { $ne: false } }
      : { slug: slugLower, isActive: { $ne: false }, isVisible: { $ne: false } };

    const product = await Product.findOne(filter)
      .select('name slug price description images image variants seo')
      .lean();

    if (!product) {
      return next();
    }

    const isPagesRoute = req.path.includes('/pages/');
    const htmlPath = isPagesRoute
      ? path.join(__dirname, '..', 'pages', 'products.html')
      : path.join(__dirname, '..', 'products.html');

    const stat = await fs.promises.stat(htmlPath);
    let cached = pdpTemplateCache.get(htmlPath);
    if (!cached || cached.mtimeMs !== stat.mtimeMs) {
      const content = await fs.promises.readFile(htmlPath, 'utf8');
      cached = { mtimeMs: stat.mtimeMs, content };
      pdpTemplateCache.set(htmlPath, cached);
    }

    const rawHost = String(req.get('x-forwarded-host') || req.get('host') || 'horologeroyale.com')
      .split(',')[0]
      .trim();
    const isLocalHost = rawHost.startsWith('localhost') || rawHost.startsWith('127.0.0.1');
    const baseUrl = process.env.PUBLIC_STOREFRONT_URL
      ? process.env.PUBLIC_STOREFRONT_URL.replace(/\/+$/, '')
      : (isLocalHost || rawHost.includes('horologeroyale.com')
          ? 'https://horologeroyale.com/hype'
          : `https://${rawHost}`);

    const html = injectPdpOgTags(cached.content, product, req.path, baseUrl);
    res.set('Cache-Control', 'public, max-age=60');
    return res.type('html').send(html);
  } catch (err) {
    console.warn('[PDP OG INJECTION FALLBACK]:', err.message);
    return next();
  }
}

app.get(['/products.html', '/pages/products.html', '/hype/products.html', '/hype/pages/products.html'], handlePdpOpenGraph);

// Static Frontend & Admin Files
app.use(express.static(path.join(__dirname, '..')));

// 404 Route Handler
app.use((req, res, next) => {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[SERVER ERROR]:', err);
  res.status(err.status || 500).json({
    success: false,
    error: err.message || 'Internal Server Error',
  });
});

// MongoDB Connection with Strict Isolation Safeguard
if (!MONGODB_URI) {
  console.error('FATAL: MONGODB_URI is not defined in environment variables.');
  process.exit(1);
}

mongoose
  .connect(MONGODB_URI)
  .then(() => {
    const activeDb = mongoose.connection.name;
    console.log(`[MONGODB] Connected successfully! Active Database: "${activeDb}"`);

    // CRITICAL DATABASE ISOLATION VERIFICATION
    if (activeDb !== 'hype-ecommerce') {
      console.error(`[CRITICAL SECURITY ALERT] Connected to "${activeDb}" instead of "hype-ecommerce". Aborting immediately!`);
      process.exit(1);
    }

    app.listen(PORT, () => {
      console.log(`[HYPE SERVER] Running on port ${PORT}`);
      console.log(`[HYPE SERVER] Health endpoint: http://localhost:${PORT}/api/health`);
    });
  })
  .catch((err) => {
    console.error('[MONGODB CONNECTION ERROR]:', err);
    process.exit(1);
  });

module.exports = app;
