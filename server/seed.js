const mongoose = require('mongoose');
const dns = require('dns');

// Configure reliable DNS servers for MongoDB Atlas SRV resolution on Windows
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (_) {}

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config();

const Category = require('./models/Category');
const Product = require('./models/Product');

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.error('FATAL: MONGODB_URI is not defined in server/.env');
  process.exit(1);
}

async function seedDatabase() {
  try {
    console.log('[SEED] Connecting to MongoDB cluster...');
    await mongoose.connect(MONGODB_URI);

    const activeDb = mongoose.connection.name;
    console.log(`[SEED] Connected to database: "${activeDb}"`);

    // ==========================================
    // CRITICAL DATABASE ISOLATION SAFEGUARD
    // ==========================================
    if (activeDb !== 'hype-ecommerce') {
      console.error(`[ABORT] Active database is "${activeDb}". STRICT ISOLATION RULE: Writes are only permitted to "hype-ecommerce".`);
      process.exit(1);
    }

    console.log('[SEED] Database verified as "hype-ecommerce". Proceeding safely...');

    // Clear ONLY Category and Product collections in hype-ecommerce
    const deletedProducts = await Product.deleteMany({});
    const deletedCategories = await Category.deleteMany({});
    console.log(`[SEED] Cleared existing records: ${deletedProducts.deletedCount} products, ${deletedCategories.deletedCount} categories.`);

    // 1. Seed Categories (100% Text-Only)
    const categoriesData = [
      { name: 'Men', slug: 'men', showInDesktopNav: true, desktopNavOrder: 1, isActive: true },
      { name: 'Women', slug: 'women', showInDesktopNav: true, desktopNavOrder: 2, isActive: true },
      { name: 'Sneakers', slug: 'sneakers', showInDesktopNav: true, desktopNavOrder: 3, isActive: true },
      { name: 'Clothing', slug: 'clothing', showInDesktopNav: true, desktopNavOrder: 4, isActive: true },
      { name: 'Accessories', slug: 'accessories', showInDesktopNav: true, desktopNavOrder: 5, isActive: true },
      { name: "What's New", slug: 'new', showInDesktopNav: true, desktopNavOrder: 6, isActive: true },
      { name: 'Apparel', slug: 'apparel', showInDesktopNav: false, desktopNavOrder: 99, isActive: true },
      { name: 'Fitness Wearables', slug: 'fitness-wearables', showInDesktopNav: false, desktopNavOrder: 99, isActive: true },
      { name: 'Perfumes', slug: 'perfumes', showInDesktopNav: false, desktopNavOrder: 99, isActive: true },
      { name: 'HYPE Exclusives', slug: 'hype', showInDesktopNav: false, desktopNavOrder: 99, isActive: true },
    ];

    const createdCategories = await Category.insertMany(categoriesData);
    console.log(`[SEED] Inserted ${createdCategories.length} categories.`);

    // Category mapping helper
    const catMap = {};
    createdCategories.forEach((c) => {
      catMap[c.slug] = c._id;
    });

    // 2. Seed Products
    const productsData = [
      {
        name: 'Shadow Graphic Heavyweight Tee',
        slug: 'shadow-graphic-heavyweight-tee',
        description: 'Premium oversized hoodie with contrasting sleeves, a relaxed fit, and a bold streetwear aesthetic. Available in multiple colours and sizes.',
        category: catMap['apparel'] || catMap['new'],
        price: 1299,
        originalPrice: 1699,
        badge: '🔥 Trending',
        images: [
          'assets/images/products/1.png',
          'assets/images/products/2.png',
          'assets/images/products/3.png',
          'assets/images/products/4.png',
        ],
        colorVariants: [
          { name: 'Brown', hex: '#423433' },
          { name: 'Green', hex: '#188729' },
          { name: 'Maroon', hex: '#9E282D' },
          { name: 'Mustard', hex: '#CB8C23' },
          { name: 'Coral', hex: '#D76060' },
        ],
        sizeVariants: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
        features: ['Premium Cotton', 'Oversized Fit', 'Easy Wash', 'Pure Comfort'],
        ratingAverage: 4.8,
        ratingCount: 124,
        soldCount: 1500,
        ratingBreakdown: { 5: 82, 4: 12, 3: 4, 2: 1, 1: 1 },
        stock: 65,
        isActive: true,
      },
      {
        name: 'Core White Sneakers',
        slug: 'core-white-sneakers',
        description: 'Clean minimalist low-top sneakers crafted with genuine tumbled leather, cushioned rubber sole, and breathable perforation for all-day comfort.',
        category: catMap['sneakers'],
        price: 2499,
        originalPrice: 3200,
        badge: 'New',
        images: [
          'assets/images/products/2.png',
          'assets/images/products/1.png',
        ],
        colorVariants: [
          { name: 'Core White', hex: '#F5F5F5' },
          { name: 'Triple Black', hex: '#1A1A1A' },
        ],
        sizeVariants: ['39', '40', '41', '42', '43', '44'],
        features: ['Tumbled Leather', 'Cushioned Insole', 'Anti-Slip Outsole'],
        ratingAverage: 4.6,
        ratingCount: 32,
        soldCount: 420,
        ratingBreakdown: { 5: 75, 4: 15, 3: 7, 2: 2, 1: 1 },
        stock: 40,
        isActive: true,
      },
      {
        name: 'Classic Denim Jacket',
        slug: 'classic-denim-jacket',
        description: 'Timeless vintage wash denim jacket with button placket, welt side pockets, and durable reinforced stitching built for layering.',
        category: catMap['apparel'],
        price: 1999,
        originalPrice: 2800,
        badge: '',
        images: [
          'assets/images/products/3.png',
          'assets/images/products/4.png',
        ],
        colorVariants: [
          { name: 'Indigo Blue', hex: '#2A4B7C' },
          { name: 'Washed Black', hex: '#333333' },
        ],
        sizeVariants: ['S', 'M', 'L', 'XL'],
        features: ['100% Cotton Denim', 'Reinforced Rivets', 'Button Cuffs'],
        ratingAverage: 4.7,
        ratingCount: 28,
        soldCount: 310,
        ratingBreakdown: { 5: 78, 4: 14, 3: 5, 2: 2, 1: 1 },
        stock: 35,
        isActive: true,
      },
      {
        name: 'Nomad Graphic Tee',
        slug: 'nomad-graphic-tee',
        description: 'Heavyweight bio-washed combed cotton t-shirt with signature high-density front and back streetwear graphics.',
        category: catMap['apparel'],
        price: 799,
        originalPrice: 1200,
        badge: '🔥 Trending',
        images: [
          'assets/images/products/4.png',
          'assets/images/products/1.png',
        ],
        colorVariants: [
          { name: 'Pitch Black', hex: '#111111' },
          { name: 'Off White', hex: '#FAFAFA' },
        ],
        sizeVariants: ['S', 'M', 'L', 'XL'],
        features: ['240 GSM Cotton', 'Bio-Washed', 'Pre-Shrunk'],
        ratingAverage: 4.5,
        ratingCount: 64,
        soldCount: 890,
        ratingBreakdown: { 5: 70, 4: 20, 3: 6, 2: 2, 1: 2 },
        stock: 80,
        isActive: true,
      },
      {
        name: 'Baggy Cargo Pants',
        slug: 'baggy-cargo-pants',
        description: 'Utility multi-pocket relaxed cargo pants featuring an elasticated drawstring waistband and adjustable ankle toggles.',
        category: catMap['apparel'],
        price: 1499,
        originalPrice: 2000,
        badge: '',
        images: [
          'assets/images/products/5.png',
          'assets/images/products/3.png',
        ],
        colorVariants: [
          { name: 'Khaki', hex: '#A89F91' },
          { name: 'Olive Green', hex: '#4B5320' },
          { name: 'Stealth Black', hex: '#1E1E1E' },
        ],
        sizeVariants: ['28', '30', '32', '34', '36'],
        features: ['6 Utility Pockets', 'Ankle Toggles', 'Cotton Twill'],
        ratingAverage: 4.6,
        ratingCount: 52,
        soldCount: 620,
        ratingBreakdown: { 5: 72, 4: 18, 3: 6, 2: 2, 1: 2 },
        stock: 45,
        isActive: true,
      },
      {
        name: 'Roadtrip Varsity Jacket',
        slug: 'roadtrip-varsity-jacket',
        description: 'Heritage wool-blend varsity jacket with faux-leather sleeves, chenille logo embroidery, and striped rib-knit collar and cuffs.',
        category: catMap['hype'] || catMap['apparel'],
        price: 2999,
        originalPrice: 3800,
        badge: '🔥 Trending',
        images: [
          'assets/images/products/1.png',
          'assets/images/products/6.png',
        ],
        colorVariants: [
          { name: 'Brown / Cream', hex: '#5C3826' },
          { name: 'Navy / White', hex: '#1A2942' },
        ],
        sizeVariants: ['M', 'L', 'XL'],
        features: ['Wool Blend Body', 'Chenille Patches', 'Snap Button Closure'],
        ratingAverage: 4.9,
        ratingCount: 78,
        soldCount: 510,
        ratingBreakdown: { 5: 90, 4: 8, 3: 2, 2: 0, 1: 0 },
        stock: 30,
        isActive: true,
      },
      {
        name: 'Cyberpunk Acid-Wash Tee',
        slug: 'cyberpunk-acid-wash-tee',
        description: 'Hand-distressed acid wash tee with futuristic graphic typography print and a relaxed drop-shoulder cut.',
        category: catMap['apparel'],
        price: 1449,
        originalPrice: 1899,
        badge: '',
        images: [
          'assets/images/products/2.png',
          'assets/images/products/5.png',
        ],
        colorVariants: [
          { name: 'Acid Charcoal', hex: '#3B3B3B' },
        ],
        sizeVariants: ['S', 'M', 'L', 'XL'],
        features: ['Hand-Dyed Acid Wash', 'Drop Shoulder', 'Heavyweight Rib Collar'],
        ratingAverage: 4.7,
        ratingCount: 98,
        soldCount: 740,
        ratingBreakdown: { 5: 80, 4: 14, 3: 4, 2: 1, 1: 1 },
        stock: 55,
        isActive: true,
      },
      {
        name: 'Noir Luxury Eau De Parfum',
        slug: 'noir-luxury-eau-de-parfum',
        description: 'Sophisticated artisanal fragrance blending dark amber, smoky oud, Italian bergamot, and spicy pink pepper.',
        category: catMap['perfumes'],
        price: 4999,
        originalPrice: 6500,
        badge: 'New',
        images: [
          'assets/images/banners/fd-2.png',
        ],
        colorVariants: [
          { name: '100ml Matte Black', hex: '#111111' },
        ],
        sizeVariants: ['50ml', '100ml'],
        features: ['Long-Lasting EDP', 'Artisanal Blend', 'Cruelty Free'],
        ratingAverage: 4.9,
        ratingCount: 42,
        soldCount: 230,
        ratingBreakdown: { 5: 92, 4: 6, 3: 2, 2: 0, 1: 0 },
        stock: 25,
        isActive: true,
      },
      {
        name: 'Pulse Pro Fitness Tracker',
        slug: 'pulse-pro-fitness-tracker',
        description: 'Next-gen AMOLED fitness tracker with continuous heart rate monitoring, SpO2 sensor, 5ATM water resistance, and 14-day battery life.',
        category: catMap['fitness-wearables'],
        price: 3499,
        originalPrice: 4999,
        badge: '🔥 Trending',
        images: [
          'assets/images/banners/fd-3.png',
        ],
        colorVariants: [
          { name: 'Obsidian Black', hex: '#1C1C1E' },
          { name: 'Midnight Blue', hex: '#1E2D4A' },
        ],
        sizeVariants: ['Standard'],
        features: ['AMOLED Display', '14-Day Battery', '5ATM Water Resistant', 'Sleep Tracking'],
        ratingAverage: 4.6,
        ratingCount: 115,
        soldCount: 980,
        ratingBreakdown: { 5: 76, 4: 16, 3: 5, 2: 2, 1: 1 },
        stock: 60,
        isActive: true,
      },
    ];

    const icons = ['cotton', 'fit', 'wash', 'comfort'];
    productsData.forEach((p) => {
      if (Array.isArray(p.features)) {
        p.features = p.features.map((f, idx) => {
          if (typeof f === 'string') {
            return { enabled: true, label: f, icon: icons[idx % icons.length] };
          }
          return f;
        });
      }
    });

    const createdProducts = await Product.insertMany(productsData);
    console.log(`[SEED] Inserted ${createdProducts.length} products successfully!`);

    console.log('[SEED] Seeding completed without errors.');
    await mongoose.disconnect();
    console.log('[SEED] Disconnected safely. Done!');
    process.exit(0);
  } catch (error) {
    console.error('[SEED ERROR]:', error);
    try {
      await mongoose.disconnect();
    } catch (_) {}
    process.exit(1);
  }
}

seedDatabase();
