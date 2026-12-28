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

let sharpLib = null;
try {
  sharpLib = require('sharp');
} catch (_) {
  sharpLib = null;
}

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI;

// CORS Configuration: Allows any localhost or 127.0.0.1 port (e.g., Live Server on :5500, :8000, :3000),
// file:// origin ('null'), as well as production FRONTEND_URL and allowed domains
const defaultAllowedDomains = [
  'https://eazprints.in',
  'https://www.eazprints.in',
  'https://horologeroyale.com',
  'https://www.horologeroyale.com',
  'https://hypebyhorologeroyale.com',
  'https://www.hypebyhorologeroyale.com'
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

// Server-Side Open Graph / Social Link Preview Injection & Cached OG Image Endpoint
// Crawlers (WhatsApp, Instagram, Telegram, iMessage, X) do not run client JS, so we inject
// product OG meta tags at the very top of <head> and serve compressed same-origin OG images.
const pdpTemplateCache = new Map();
const ogImageCache = new Map();
const OG_IMAGE_CACHE_MAX = 150;
const OG_IMAGE_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const PROJECT_ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_OG_COVER_PATH = path.join(PROJECT_ROOT_DIR, 'assets', 'images', 'og-cover.jpg');
const FALLBACK_LOGO_PATH = path.join(PROJECT_ROOT_DIR, 'assets', 'images', 'logo.png');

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

function extractPrimaryProductImage(product) {
  if (!product) return '';
  const candidates = [
    product.seo && product.seo.ogImage,
    Array.isArray(product.images) && product.images.length > 0 ? product.images[0] : '',
    product.image,
    Array.isArray(product.variants) && product.variants[0] && Array.isArray(product.variants[0].images)
      ? product.variants[0].images[0]
      : '',
  ];
  for (const item of candidates) {
    if (typeof item === 'string' && item.trim()) return item.trim();
    if (item && typeof item === 'object' && typeof item.url === 'string' && item.url.trim()) {
      return item.url.trim();
    }
  }
  return '';
}

function getCachedOgImage(key) {
  const entry = ogImageCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    ogImageCache.delete(key);
    return null;
  }
  // Refresh LRU recency
  ogImageCache.delete(key);
  ogImageCache.set(key, entry);
  return entry;
}

function setCachedOgImage(key, value) {
  if (ogImageCache.has(key)) {
    ogImageCache.delete(key);
  }
  ogImageCache.set(key, {
    buffer: value.buffer,
    contentType: value.contentType,
    expiresAt: Date.now() + OG_IMAGE_CACHE_TTL_MS,
  });
  while (ogImageCache.size > OG_IMAGE_CACHE_MAX) {
    const oldestKey = ogImageCache.keys().next().value;
    if (oldestKey === undefined) break;
    ogImageCache.delete(oldestKey);
  }
}

function detectImageMime(hintPathOrUrl, headerMime, buf) {
  if (buf && buf.length >= 12) {
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
    if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
    if (buf.subarray(0, 4).toString('ascii') === 'GIF8') return 'image/gif';
    if (buf.subarray(4, 12).toString('ascii') === 'ftypavif') return 'image/avif';
    const headTxt = buf.subarray(0, 128).toString('utf8').trimStart();
    if (headTxt.startsWith('<svg') || headTxt.startsWith('<?xml')) return 'image/svg+xml';
  }
  if (headerMime && String(headerMime).toLowerCase().startsWith('image/')) {
    return String(headerMime).split(';')[0].trim().toLowerCase();
  }
  const clean = String(hintPathOrUrl || '').split('?')[0].toLowerCase();
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg') || clean.endsWith('.jfif')) return 'image/jpeg';
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.gif')) return 'image/gif';
  if (clean.endsWith('.avif')) return 'image/avif';
  if (clean.endsWith('.svg')) return 'image/svg+xml';
  return 'image/png';
}

function resolveLocalAssetPath(rawPath) {
  let cleaned = String(rawPath || '').trim().split('?')[0].split('#')[0];
  if (!cleaned) return null;

  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const parsed = new URL(cleaned);
      if (
        !parsed.hostname.includes('horologeroyale.com') &&
        !parsed.hostname.includes('localhost') &&
        !parsed.hostname.includes('127.0.0.1')
      ) {
        return null;
      }
      cleaned = parsed.pathname || '';
    } catch (_) {
      return null;
    }
  }

  cleaned = cleaned.replace(/^(\.\.\/|\.\/)+/, '').replace(/^\/+/, '');
  if (cleaned.startsWith('hype/')) {
    cleaned = cleaned.slice('hype/'.length);
  }

  const attempts = [cleaned];
  try {
    const decoded = decodeURIComponent(cleaned);
    if (decoded !== cleaned) attempts.push(decoded);
  } catch (_) {}

  for (const rel of attempts) {
    const absPath = path.resolve(PROJECT_ROOT_DIR, rel);
    if (!absPath.startsWith(PROJECT_ROOT_DIR + path.sep)) continue;
    if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
      return absPath;
    }
  }
  return null;
}

async function fetchRemoteImageBuffer(urlStr) {
  let targetUrl = urlStr;
  try {
    const u = new URL(urlStr);
    u.pathname = u.pathname
      .split('/')
      .map((seg) => (seg ? encodeUrlSegmentSafe(seg) : ''))
      .join('/');
    targetUrl = u.toString();
  } catch (_) {
    targetUrl = urlStr.replace(/ /g, '%20').replace(/'/g, '%27').replace(/"/g, '%22');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; HypeOgImageFetcher/1.0)',
        Accept: 'image/*,*/*;q=0.8',
      },
    });
    if (!res.ok) return null;
    const cType = String(res.headers.get('content-type') || '').toLowerCase();
    if (cType && !cType.startsWith('image/') && !cType.includes('octet-stream')) {
      return null;
    }
    const arrBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrBuf);
    if (!buf.length) return null;
    return {
      buffer: buf,
      contentType: detectImageMime(targetUrl, cType, buf),
    };
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function buildProcessedOgImage(rawImg) {
  let loaded = null;

  if (rawImg) {
    const localFile = resolveLocalAssetPath(rawImg);
    if (localFile) {
      const buf = await fs.promises.readFile(localFile);
      loaded = {
        buffer: buf,
        contentType: detectImageMime(localFile, '', buf),
      };
    } else if (/^https?:\/\//i.test(rawImg)) {
      loaded = await fetchRemoteImageBuffer(rawImg);
    }
  }

  if (!loaded) {
    const coverPath = fs.existsSync(DEFAULT_OG_COVER_PATH) ? DEFAULT_OG_COVER_PATH : FALLBACK_LOGO_PATH;
    const coverBuf = await fs.promises.readFile(coverPath);
    loaded = {
      buffer: coverBuf,
      contentType: detectImageMime(coverPath, coverPath.endsWith('.jpg') ? 'image/jpeg' : 'image/png', coverBuf),
    };
  }

  if (sharpLib) {
    try {
      const jpegBuf = await sharpLib(loaded.buffer)
        .rotate()
        .resize(800, 800, {
          fit: 'contain',
          background: { r: 255, g: 255, b: 255, alpha: 1 },
        })
        .flatten({ background: { r: 255, g: 255, b: 255 } })
        .jpeg({ quality: 80 })
        .toBuffer();
      return { buffer: jpegBuf, contentType: 'image/jpeg' };
    } catch (sharpErr) {
      console.warn('[OG IMAGE SHARP FALLBACK]:', sharpErr.message);
    }
  }

  return loaded;
}

function resolvePublicStorefrontBase(req) {
  const rawHost = String(req.get('x-forwarded-host') || req.get('host') || 'hypebyhorologeroyale.com')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const hostNoPort = rawHost.split(':')[0];
  const isLocalHost = hostNoPort === 'localhost' || hostNoPort === '127.0.0.1';
  if (process.env.PUBLIC_STOREFRONT_URL) {
    return process.env.PUBLIC_STOREFRONT_URL.replace(/\/+$/, '');
  }
  if (hostNoPort === 'horologeroyale.com' || hostNoPort === 'www.horologeroyale.com') {
    return 'https://horologeroyale.com/hype';
  }
  if (isLocalHost) {
    return 'https://hypebyhorologeroyale.com';
  }
  return `https://${rawHost}`;
}

function injectPdpOgTags(htmlTemplate, product, reqPath, baseUrl) {
  const cleanBase = String(baseUrl || 'https://hypebyhorologeroyale.com').replace(/\/+$/, '');
  const slugVal = String((product && (product.slug || product._id)) || '').trim();
  const pageRelPath = String(reqPath || '').includes('/pages/') ? 'pages/products' : 'products';
  const shareUrl = slugVal
    ? `${cleanBase}/${pageRelPath}?slug=${encodeURIComponent(slugVal)}`
    : `${cleanBase}/${pageRelPath}`;

  const hasPrimaryImg = Boolean(extractPrimaryProductImage(product));
  const ogImageUrl = hasPrimaryImg
    ? `${cleanBase}/api/og-image${slugVal ? `?slug=${encodeURIComponent(slugVal)}` : ''}`
    : `${cleanBase}/assets/images/og-cover.jpg`;

  const productName = String((product && product.name) || 'HYPE Product').trim();
  const titleText = (product && product.seo && product.seo.metaTitle && product.seo.metaTitle.trim())
    ? product.seo.metaTitle.trim()
    : `${productName} | HYPE`;

  const priceNum = Number(product && product.price);
  const priceLabel = Number.isFinite(priceNum) && priceNum > 0
    ? `₹${priceNum.toLocaleString('en-IN')}`
    : '';
  const rawDesc = String((product && product.seo && product.seo.metaDescription) || (product && product.description) || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const fallbackDesc = priceLabel
    ? `Shop ${productName} at HYPE — ${priceLabel}. Wear Your Own Hype.`
    : `Shop ${productName} at HYPE — Wear Your Own Hype.`;
  let descText = rawDesc
    ? (priceLabel && !(product && product.seo && product.seo.metaDescription) ? `${priceLabel} — ${rawDesc}` : rawDesc)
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
    ...(!hasPrimaryImg
      ? [
          `<meta property="og:image:type" content="image/jpeg">`,
          `<meta property="og:image:width" content="1200">`,
          `<meta property="og:image:height" content="630">`,
        ]
      : sharpLib
      ? [
          `<meta property="og:image:type" content="image/jpeg">`,
          `<meta property="og:image:width" content="800">`,
          `<meta property="og:image:height" content="800">`,
        ]
      : []),
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(titleText)}">`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(descText)}">`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(ogImageUrl)}">`
  ].join('\n    ');

  let out = htmlTemplate
    .replace(/<title>[\s\S]*?<\/title>/gi, '')
    .replace(/<meta\s+(?:name|property)=["'](?:description|og:[^"']+|twitter:[^"']+)["'][^>]*>\s*/gi, '');

  if (/<head[^>]*>/i.test(out)) {
    out = out.replace(/<head([^>]*)>/i, `<head$1>\n    ${ogBlock}`);
  } else if (/<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, `    ${ogBlock}\n</head>`);
  } else {
    out = `${ogBlock}\n${out}`;
  }
  return out;
}

async function handleOgImage(req, res) {
  try {
    const slug = String((req.query && req.query.slug) || '').trim();
    const cacheKey = slug ? slug.toLowerCase() : '__default_logo__';

    const cached = getCachedOgImage(cacheKey);
    if (cached) {
      res.set('Cache-Control', 'public, max-age=21600');
      res.set('Content-Type', cached.contentType);
      return res.send(cached.buffer);
    }

    let rawPrimaryImg = '';
    if (slug && mongoose.connection.readyState === 1) {
      const slugLower = slug.toLowerCase();
      const filter = mongoose.Types.ObjectId.isValid(slug)
        ? { $or: [{ slug: slugLower }, { _id: slug }], isActive: { $ne: false }, isVisible: { $ne: false } }
        : { slug: slugLower, isActive: { $ne: false }, isVisible: { $ne: false } };

      const product = await Product.findOne(filter)
        .select('slug images image variants seo')
        .lean();
      rawPrimaryImg = extractPrimaryProductImage(product);
    }

    const processed = await buildProcessedOgImage(rawPrimaryImg);
    setCachedOgImage(cacheKey, processed);

    res.set('Cache-Control', 'public, max-age=21600');
    res.set('Content-Type', processed.contentType);
    return res.send(processed.buffer);
  } catch (err) {
    console.warn('[OG IMAGE ERROR]:', err.message);
    const coverPath = fs.existsSync(DEFAULT_OG_COVER_PATH) ? DEFAULT_OG_COVER_PATH : FALLBACK_LOGO_PATH;
    try {
      const coverBuf = await fs.promises.readFile(coverPath);
      res.set('Cache-Control', 'public, max-age=300');
      res.set('Content-Type', coverPath.endsWith('.jpg') ? 'image/jpeg' : 'image/png');
      return res.send(coverBuf);
    } catch (_) {
      return res.status(404).end();
    }
  }
}

async function readPdpHtmlTemplate(reqPath) {
  const isPagesRoute = String(reqPath || '').includes('/pages/');
  const htmlPath = isPagesRoute
    ? path.join(PROJECT_ROOT_DIR, 'pages', 'products.html')
    : path.join(PROJECT_ROOT_DIR, 'products.html');

  const stat = await fs.promises.stat(htmlPath);
  let cached = pdpTemplateCache.get(htmlPath);
  if (!cached || cached.mtimeMs !== stat.mtimeMs) {
    const content = await fs.promises.readFile(htmlPath, 'utf8');
    cached = { mtimeMs: stat.mtimeMs, content };
    pdpTemplateCache.set(htmlPath, cached);
  }
  return cached.content;
}

async function handlePdpOpenGraph(req, res, next) {
  try {
    const slug = String((req.query && req.query.slug) || '').trim();
    const isOgAlias = req.path === '/og-product' || req.path === '/hype/og-product';
    if (!slug || mongoose.connection.readyState !== 1) {
      if (isOgAlias) {
        const template = await readPdpHtmlTemplate(req.path);
        return res.type('html').send(template);
      }
      return next();
    }

    const slugLower = slug.toLowerCase();
    const filter = mongoose.Types.ObjectId.isValid(slug)
      ? { $or: [{ slug: slugLower }, { _id: slug }], isActive: { $ne: false }, isVisible: { $ne: false } }
      : { slug: slugLower, isActive: { $ne: false }, isVisible: { $ne: false } };

    const product = await Product.findOne(filter)
      .select('name slug price description images image variants seo')
      .lean();

    const template = await readPdpHtmlTemplate(req.path);
    if (!product) {
      if (isOgAlias) {
        return res.type('html').send(template);
      }
      return next();
    }

    const baseUrl = resolvePublicStorefrontBase(req);
    const html = injectPdpOgTags(template, product, req.path, baseUrl);
    res.set('Cache-Control', 'public, max-age=60');
    return res.type('html').send(html);
  } catch (err) {
    console.warn('[PDP OG INJECTION FALLBACK]:', err.message);
    return next();
  }
}

app.get(['/api/og-image', '/hype/api/og-image'], handleOgImage);
app.get(['/og-product', '/hype/og-product', '/products', '/pages/products', '/hype/products', '/hype/pages/products', '/products.html', '/pages/products.html', '/hype/products.html', '/hype/pages/products.html'], handlePdpOpenGraph);
app.get(['/admin', '/admin/', '/hype/admin', '/hype/admin/'], (req, res) => {
  const cleanPrefix = req.path.startsWith('/hype/') ? '/hype/admin/dashboard' : '/admin/dashboard';
  return res.redirect(301, cleanPrefix);
});

// Static Frontend & Admin Files (Extensionless clean URL support)
app.use(express.static(path.join(__dirname, '..'), { extensions: ['html'] }));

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
