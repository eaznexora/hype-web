const mongoose = require('mongoose');
const dns = require('dns');
const bcrypt = require('bcryptjs');

// Configure reliable DNS servers for MongoDB Atlas SRV resolution on Windows
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (_) {}

require('dotenv').config();

const User = require('./models/User');
const Order = require('./models/Order');
const Product = require('./models/Product');
const Category = require('./models/Category');

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.error('FATAL: MONGODB_URI is not defined in server/.env');
  process.exit(1);
}

async function seedAdmin() {
  try {
    console.log('[ADMIN SEED] Connecting to MongoDB Atlas cluster...');
    await mongoose.connect(MONGODB_URI);

    const activeDb = mongoose.connection.name;
    console.log(`[ADMIN SEED] Connected to database: "${activeDb}"`);

    // ==========================================
    // CRITICAL DATABASE ISOLATION SAFEGUARD
    // ==========================================
    if (activeDb !== 'hype-ecommerce') {
      console.error(`[ABORT] Active database is "${activeDb}". STRICT ISOLATION RULE: Writes are only permitted to "hype-ecommerce".`);
      process.exit(1);
    }

    console.log('[ADMIN SEED] Database verified as "hype-ecommerce". Safe to proceed.');

    // 1. Create or Update Master Admin
    const adminEmail = (process.env.ADMIN_EMAIL || 'admin@hype-store.com').toLowerCase().trim();
    const adminPassword = process.env.ADMIN_PASSWORD || 'HypeAdmin@2026!';
    const adminName = 'HYPE Master Admin';

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(adminPassword, salt);

    let admin = await User.findOne({ email: adminEmail });

    if (admin) {
      admin.name = adminName;
      admin.passwordHash = passwordHash;
      admin.role = 'admin';
      admin.isActive = true;
      await admin.save();
      console.log(`[ADMIN SEED] Existing admin account "${adminEmail}" updated with fresh credentials.`);
    } else {
      admin = new User({
        name: adminName,
        email: adminEmail,
        passwordHash,
        role: 'admin',
        isActive: true,
      });
      await admin.save();
      console.log(`[ADMIN SEED] Created new master admin account: "${adminEmail}".`);
    }

    // 2. Real customer orders count verification
    const existingOrdersCount = await Order.countDocuments();
    console.log(`[ADMIN SEED] Order collection in hype-ecommerce verified: ${existingOrdersCount} live customer orders.`);

    console.log('\n=============================================================');
    console.log(' [HYPE ADMIN SEED] MASTER ADMINISTRATOR ACCOUNT READY');
    console.log('=============================================================');
    console.log(` Database:   ${activeDb} (VERIFIED ISOLATED)`);
    console.log(` Name:       ${adminName}`);
    console.log(` Email:      ${adminEmail}`);
    console.log(` Password:   ${adminPassword}`);
    console.log(` Role:       ${admin.role}`);
    console.log('=============================================================\n');

    await mongoose.disconnect();
    console.log('[ADMIN SEED] Database disconnected safely. Done!');
    process.exit(0);
  } catch (error) {
    console.error('[ADMIN SEED ERROR]:', error);
    try {
      await mongoose.disconnect();
    } catch (_) {}
    process.exit(1);
  }
}

seedAdmin();
