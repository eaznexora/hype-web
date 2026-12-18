const AttentionBanner = require('../models/AttentionBanner');
const HomepageSection = require('../models/HomepageSection');

const DEFAULT_SECTION_TITLES = {
  1: { title: 'You might also like!', filterType: 'latest', categorySlug: '' },
  2: { title: 'Trending Drops', filterType: 'trending', categorySlug: '' },
  3: { title: 'Streetwear Picks', filterType: 'category', categorySlug: 'clothing' },
  4: { title: 'Best Sellers', filterType: 'latest', categorySlug: '' },
};

/**
 * Fetch live AttentionBanners and HomepageSections and assemble the default interleaved homepage stack.
 */
async function buildLiveHomepageBlocks() {
  const [attDocs, secDocs] = await Promise.all([
    AttentionBanner.find().sort({ displayOrder: 1, createdAt: 1 }).lean(),
    HomepageSection.find().lean(),
  ]);

  const effectiveAtt = attDocs.length > 0
    ? attDocs
    : [
        {
          _id: 'default-fresh-drops',
          name: 'Fresh Drops',
          isActive: true,
          displayOrder: 1,
        },
      ];

  const secBySlot = new Map(secDocs.map((s) => [Number(s.slotNumber), s]));
  const effectiveSections = [1, 2, 3, 4].map((slot) => {
    const dbSec = secBySlot.get(slot);
    if (dbSec) return dbSec;
    const def = DEFAULT_SECTION_TITLES[slot];
    return {
      slotNumber: slot,
      title: def.title,
      filterType: def.filterType,
      categorySlug: def.categorySlug,
      isActive: true,
    };
  });

  const blocks = [];

  blocks.push({
    key: 'hero-carousel',
    type: 'hero-carousel',
    label: 'Hero Carousel Banner',
    bannerType: 'homepage-hero',
    slotNumber: null,
    attentionBannerId: '',
    isVisible: true,
    editUrl: 'homepage-banners.html',
    meta: 'Slides 1–3',
  });

  blocks.push({
    key: 'promo-grid',
    type: 'promo-grid',
    label: '4-Card Mini Promo Banners',
    bannerType: 'promo-banner',
    slotNumber: null,
    attentionBannerId: '',
    isVisible: true,
    editUrl: 'homepage-banners.html',
    meta: '4 Promo Cards',
  });

  const makeAttBlock = (banner) => {
    const attId = String(banner._id);
    return {
      key: `attention-banner-${attId}`,
      type: 'attention-banner',
      label: banner.name || 'Attention Banner',
      bannerType: '',
      slotNumber: null,
      attentionBannerId: attId,
      isVisible: banner.isActive !== false,
      editUrl: 'attention-banners.html',
      meta: `${Array.isArray(banner.cards) ? banner.cards.length : 4} Cards`,
    };
  };

  const makeSecBlock = (sec) => {
    const slot = Number(sec.slotNumber);
    const filterLabel = sec.filterType === 'category' && sec.categorySlug
      ? `Category: ${sec.categorySlug}`
      : (sec.filterType || 'latest').toUpperCase();
    return {
      key: `product-section-${slot}`,
      type: 'product-section',
      label: sec.title || `Product Section #${slot}`,
      bannerType: '',
      slotNumber: slot,
      attentionBannerId: '',
      isVisible: sec.isActive !== false,
      editUrl: 'homepage-sections.html',
      meta: `Slot #${slot} • ${filterLabel}`,
    };
  };

  // Match current storefront interleaving order: Att0, Sec1, Att1, Sec2, Att2, Sec3, Sec4, Att3+
  if (effectiveAtt[0]) blocks.push(makeAttBlock(effectiveAtt[0]));
  if (effectiveSections[0]) blocks.push(makeSecBlock(effectiveSections[0]));
  if (effectiveAtt[1]) blocks.push(makeAttBlock(effectiveAtt[1]));
  if (effectiveSections[1]) blocks.push(makeSecBlock(effectiveSections[1]));
  if (effectiveAtt[2]) blocks.push(makeAttBlock(effectiveAtt[2]));
  if (effectiveSections[2]) blocks.push(makeSecBlock(effectiveSections[2]));
  if (effectiveSections[3]) blocks.push(makeSecBlock(effectiveSections[3]));
  if (effectiveAtt.length > 3) {
    effectiveAtt.slice(3).forEach((extra) => blocks.push(makeAttBlock(extra)));
  }

  return blocks.map((b, idx) => ({ ...b, order: idx }));
}

/**
 * Reconcile a saved layout array against live DB blocks so deleted banners disappear cleanly
 * and newly created banners are automatically appended at the end.
 */
async function resolveHomepageLayout(savedLayout = []) {
  const liveBlocks = await buildLiveHomepageBlocks();
  if (!Array.isArray(savedLayout) || savedLayout.length === 0) {
    return {
      isCustomized: false,
      layout: liveBlocks,
    };
  }

  const liveByKey = new Map(liveBlocks.map((b) => [b.key, b]));
  const merged = [];
  const seen = new Set();

  const sortedSaved = [...savedLayout].sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  for (const savedItem of sortedSaved) {
    if (!savedItem || !savedItem.key) continue;
    const key = String(savedItem.key).trim();
    const liveMatch = liveByKey.get(key);
    if (!liveMatch) continue; // Deleted banner drops cleanly
    if (seen.has(key)) continue;
    seen.add(key);

    merged.push({
      ...liveMatch,
      label: liveMatch.label || savedItem.label || '',
      isVisible: savedItem.isVisible !== false,
    });
  }

  // Append any newly created live blocks not yet referenced in saved layout
  for (const liveItem of liveBlocks) {
    if (!seen.has(liveItem.key)) {
      seen.add(liveItem.key);
      merged.push(liveItem);
    }
  }

  return {
    isCustomized: true,
    layout: merged.map((b, idx) => ({ ...b, order: idx })),
  };
}

module.exports = {
  buildLiveHomepageBlocks,
  resolveHomepageLayout,
};
