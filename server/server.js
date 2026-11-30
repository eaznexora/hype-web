const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const morgan = require('morgan');
const dns = require('dns');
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
