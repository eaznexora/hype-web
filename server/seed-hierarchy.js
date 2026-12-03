const mongoose = require('mongoose');
const dns = require('dns');
const path = require('path');

// Configure reliable DNS servers for MongoDB Atlas SRV resolution on Windows
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (_) {}

require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config();

const Category = require('./models/Category');

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.error('FATAL: MONGODB_URI is not defined in server/.env');
  process.exit(1);
}

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

// Presets keyed by existing Level-1 slug/name keywords
const HIERARCHY_BLUEPRINTS = {
  men: [
    {
      name: 'Topwear',
      slug: 'topwear',
      children: ['Oversized Tees', 'Hoodies & Sweatshirts', 'Shirts'],
    },
    {
      name: 'Bottomwear',
      slug: 'bottomwear',
      children: ['Cargo Pants', 'Baggy Denim', 'Joggers'],
    },
    {
      name: 'Outerwear',
      slug: 'outerwear',
      children: ['Jackets', 'Varsity Bombers'],
    },
    {
      name: 'Coord Sets',
      slug: 'coord-sets',
      children: [],
    },
  ],
  women: [
    {
      name: 'Topwear',
      slug: 'topwear',
      children: ['Oversized Tees', 'Hoodies & Sweatshirts', 'Cropped Tops'],
    },
    {
      name: 'Bottomwear',
      slug: 'bottomwear',
      children: ['Cargo Pants', 'Baggy Denim', 'Wide-Leg Joggers'],
    },
    {
      name: 'Outerwear',
      slug: 'outerwear',
      children: ['Puffer Jackets', 'Varsity Bombers'],
    },
  ],
  clothing: [
    {
      name: 'Topwear',
      slug: 'topwear',
      children: ['Oversized Tees', 'Hoodies & Sweatshirts', 'Shirts'],
    },
    {
      name: 'Bottomwear',
      slug: 'bottomwear',
      children: ['Cargo Pants', 'Baggy Denim', 'Joggers'],
    },
    {
      name: 'Outerwear',
      slug: 'outerwear',
      children: ['Jackets', 'Varsity Bombers'],
    },
  ],
  apparel: [
    {
      name: 'Topwear',
      slug: 'topwear',
      children: ['Oversized Tees', 'Hoodies & Sweatshirts', 'Shirts'],
    },
    {
      name: 'Bottomwear',
      slug: 'bottomwear',
      children: ['Cargo Pants', 'Baggy Denim', 'Joggers'],
    },
    {
      name: 'Outerwear',
      slug: 'outerwear',
      children: ['Jackets', 'Varsity Bombers'],
    },
  ],
  sneakers: [
    {
      name: 'Low-Tops',
      slug: 'low-tops',
      children: ['Court Classics', 'Skate Silhouettes'],
    },
    {
      name: 'High-Tops',
      slug: 'high-tops',
      children: ['Street Basketball', 'Canvas Highs'],
    },
    {
      name: 'Lifestyle Runners',
      slug: 'lifestyle-runners',
      children: ['Chunky Silhouettes', 'Retro Classics'],
    },
  ],
  accessories: [
    {
      name: 'Bags & Crossbodies',
      slug: 'bags-crossbodies',
      children: ['Utility Slings', 'Tote Bags'],
    },
    {
      name: 'Headwear',
      slug: 'headwear',
      children: ['Caps', 'Beanies'],
    },
    {
      name: 'Everyday Carry',
      slug: 'everyday-carry',
      children: ['Wallets', 'Eyewear'],
    },
  ],
  'fitness-wearables': [
    {
      name: 'Smart Watches',
      slug: 'smart-watches',
      children: ['AMOLED Editions', 'Rugged Trackers'],
    },
    {
      name: 'Fitness Bands',
      slug: 'fitness-bands',
      children: ['Heart-Rate Bands', 'Minimal Straps'],
    },
    {
      name: 'Workout Gear',
      slug: 'workout-gear',
      children: ['Training Gloves', 'Compression Sleeves'],
    },
  ],
  perfumes: [
    {
      name: 'Eau de Parfum',
      slug: 'eau-de-parfum',
      children: ['Woody & Oud', 'Fresh & Citrus'],
    },
    {
      name: 'Travel Atomizers',
      slug: 'travel-atomizers',
      children: ['10ml Pocket Sprays', 'Discovery Sets'],
    },
    {
      name: 'Attars & Oils',
      slug: 'attars-oils',
      children: [],
    },
  ],
  new: [
    {
      name: 'Weekly Drops',
      slug: 'weekly-drops',
      children: ['Limited Capsules', 'Artist Collabs'],
    },
    {
      name: 'Seasonal Edits',
      slug: 'seasonal-edits',
      children: ['Winter Layering', 'Monsoon Utility'],
    },
    {
      name: 'Restocks',
      slug: 'restocks',
      children: [],
    },
  ],
  hype: [
    {
      name: 'Collector Editions',
      slug: 'collector-editions',
      children: ['Numbered Drops', 'Archive Vault'],
    },
    {
      name: 'Designer Collabs',
      slug: 'designer-collabs',
      children: ['Graphic Series', 'Cut & Sew'],
    },
    {
      name: 'VIP Early Access',
      slug: 'vip-early-access',
      children: [],
    },
  ],
};

function getBlueprintForRoot(rootCat) {
  const s = slugify(rootCat.slug || rootCat.name);
  if (HIERARCHY_BLUEPRINTS[s]) return HIERARCHY_BLUEPRINTS[s];
  if (s.includes('new')) return HIERARCHY_BLUEPRINTS.new;
  if (s.includes('exclusive') || s === 'hype') return HIERARCHY_BLUEPRINTS.hype;
  if (s.includes('wearable') || s.includes('fitness')) return HIERARCHY_BLUEPRINTS['fitness-wearables'];
  if (s.includes('perfume') || s.includes('fragrance')) return HIERARCHY_BLUEPRINTS.perfumes;
  if (s.includes('sneaker') || s.includes('shoe') || s.includes('footwear')) return HIERARCHY_BLUEPRINTS.sneakers;
  if (s.includes('accessor')) return HIERARCHY_BLUEPRINTS.accessories;
  if (s.includes('women')) return HIERARCHY_BLUEPRINTS.women;
  if (s.includes('men')) return HIERARCHY_BLUEPRINTS.men;
  if (s.includes('cloth') || s.includes('apparel')) return HIERARCHY_BLUEPRINTS.clothing;

  // Generic fallback for any custom admin-created Level-1 category
  return [
    {
      name: 'Core Essentials',
      slug: 'core-essentials',
      children: ['Signature Pieces', 'Everyday Basics'],
    },
    {
      name: 'Limited Drops',
      slug: 'limited-drops',
      children: ['Capsule Releases', 'Collector Picks'],
    },
    {
      name: 'Archive Picks',
      slug: 'archive-picks',
      children: [],
    },
  ];
}

async function upsertChildCategory({ name, slug, parentDoc, level, displayOrder }) {
  const ancestors = [...(parentDoc.ancestors || []), parentDoc._id];
  const existing = await Category.findOne({
    $or: [{ slug }, { parent: parentDoc._id, name }],
  });

  if (existing) {
    existing.name = name;
    existing.parent = parentDoc._id;
    existing.level = level;
    existing.ancestors = ancestors;
    existing.displayOrder = displayOrder;
    existing.isActive = true;
    existing.showInDesktopNav = false;
    existing.desktopNavOrder = 99;
    if (!existing.cardImage) existing.cardImage = 'assets/images/logo.png';
    return existing.save();
  }

  return Category.findOneAndUpdate(
    { slug },
    {
      $set: {
        name,
        slug,
        parent: parentDoc._id,
        level,
        ancestors,
        displayOrder,
        isActive: true,
        showInDesktopNav: false,
        desktopNavOrder: 99,
      },
      $setOnInsert: {
        cardImage: 'assets/images/logo.png',
        heroDesktopImage: '',
        heroMobileImage: '',
        description: `${name} collection under ${parentDoc.name}`,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

async function seedHierarchy() {
  try {
    console.log('[SEED-HIERARCHY] Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);

    const activeDb = mongoose.connection.name;
    console.log(`[SEED-HIERARCHY] Connected to database: "${activeDb}"`);

    if (activeDb !== 'hype-ecommerce') {
      console.error(
        `[ABORT] Active database is "${activeDb}". STRICT ISOLATION RULE: Writes are only permitted to "hype-ecommerce".`
      );
      process.exit(1);
    }

    // Ensure compound { parent: 1, name: 1 } index is ready and legacy name_1 is dropped
    await Category.ensureHierarchyIndexes();
    await Category.syncIndexes();

    // Normalize all top-level categories in DB (schema defaults mask missing DB fields in JS)
    await Category.updateMany(
      { $or: [{ parent: null }, { parent: { $exists: false } }] },
      { $set: { level: 1, parent: null, ancestors: [] } }
    );

    const rootCategories = await Category.find({
      $or: [{ level: 1 }, { parent: null }, { parent: { $exists: false } }],
    }).sort({ desktopNavOrder: 1, name: 1 });

    if (rootCategories.length === 0) {
      console.warn('[SEED-HIERARCHY] No Level-1 categories found. Run server/seed.js first or add categories in Admin.');
      process.exit(0);
    }

    console.log(`[SEED-HIERARCHY] Found ${rootCategories.length} Level-1 categories.`);

    let l2Count = 0;
    let l3Count = 0;

    for (let rIdx = 0; rIdx < rootCategories.length; rIdx++) {
      const root = rootCategories[rIdx];

      const blueprint = getBlueprintForRoot(root);

      for (let sIdx = 0; sIdx < blueprint.length; sIdx++) {
        const subSpec = blueprint[sIdx];
        const l2Slug = `${slugify(root.slug)}-${slugify(subSpec.slug || subSpec.name)}`;

        const l2Doc = await upsertChildCategory({
          name: subSpec.name,
          slug: l2Slug,
          parentDoc: root,
          level: 2,
          displayOrder: sIdx + 1,
        });
        l2Count++;

        const children = Array.isArray(subSpec.children) ? subSpec.children : [];
        for (let cIdx = 0; cIdx < children.length; cIdx++) {
          const l3Name = children[cIdx];
          const l3Slug = `${l2Slug}-${slugify(l3Name)}`;

          await upsertChildCategory({
            name: l3Name,
            slug: l3Slug,
            parentDoc: l2Doc,
            level: 3,
            displayOrder: cIdx + 1,
          });
          l3Count++;
        }
      }

      console.log(`  ✔ ${root.name} (${root.slug}) -> ${blueprint.length} L2 subcategories synced`);
    }

    const [totalL1, totalL2, totalL3] = await Promise.all([
      Category.countDocuments({ level: 1 }),
      Category.countDocuments({ level: 2 }),
      Category.countDocuments({ level: 3 }),
    ]);

    console.log('\n[SEED-HIERARCHY] Complete!');
    console.log(`  Processed: ${rootCategories.length} L1 | ${l2Count} L2 | ${l3Count} L3`);
    console.log(`  DB Totals: ${totalL1} L1 | ${totalL2} L2 | ${totalL3} L3 (${totalL1 + totalL2 + totalL3} total)`);
    process.exit(0);
  } catch (err) {
    console.error('[SEED-HIERARCHY ERROR]:', err);
    process.exit(1);
  }
}

seedHierarchy();
