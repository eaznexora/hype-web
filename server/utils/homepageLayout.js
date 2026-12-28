const Banner = require('../models/Banner');
const AttentionBanner = require('../models/AttentionBanner');
const HomepageSection = require('../models/HomepageSection');

const DEFAULT_SECTION_TITLES = {
  1: { title: 'You might also like!', filterType: 'latest', categorySlug: '' },
  2: { title: 'Trending Drops', filterType: 'trending', categorySlug: '' },
  3: { title: 'Streetwear Picks', filterType: 'category', categorySlug: 'clothing' },
  4: { title: 'Best Sellers', filterType: 'latest', categorySlug: '' },
};

/**
 * Fetch live Banners, AttentionBanners, and HomepageSections and assemble the default interleaved homepage stack.
 */
async function buildLiveHomepageBlocks() {
  const [bannerDocs, attDocs, secDocs] = await Promise.all([
    Banner.find({ type: { $in: ['homepage-hero', 'promo-banner'] }, isActive: { $ne: false } })
      .sort({ slotNumber: 1 })
      .lean(),
    AttentionBanner.find().sort({ displayOrder: 1, createdAt: 1 }).lean(),
    HomepageSection.find().lean(),
  ]);

  const heroBanners = bannerDocs.filter((b) => b.type === 'homepage-hero');
  const heroImgs = heroBanners.map((b) => b.desktopImage || b.mobileImage).filter(Boolean);

  const promoBanners = bannerDocs.filter((b) => b.type === 'promo-banner').slice(0, 4);
  const promoImgs = promoBanners.map((b) => b.desktopImage || b.mobileImage).filter(Boolean);

  const effectiveAtt = attDocs.length > 0
    ? attDocs
    : [
        {
          _id: 'default-fresh-drops',
          name: 'Fresh Drops',
          titleImage: 'assets/images/FRESHDROP.png',
          desktopBgImage: 'assets/images/banners/freshdrop-background.jpg',
          cards: [
            { slot: 1, image: 'assets/images/fd-1.png' },
            { slot: 2, image: 'assets/images/fd-2.png' },
            { slot: 3, image: 'assets/images/fd-3.png' },
            { slot: 4, image: 'assets/images/fd-4.png' },
          ],
          isActive: true,
          displayOrder: 1,
        },
      ];

  const secBySlot = new Map(secDocs.map((s) => [Number(s.slotNumber), s]));
  const baseSections = [1, 2, 3, 4].map((slot) => {
    const dbSec = secBySlot.get(slot);
    if (dbSec) return dbSec;
    const def = DEFAULT_SECTION_TITLES[slot];
    return {
      slotNumber: slot,
      title: def.title,
      filterType: def.filterType,
      categorySlug: def.categorySlug,
      maxItems: 6,
      isActive: true,
      isCustom: false,
    };
  });
  const customSections = secDocs
    .filter((s) => Number(s.slotNumber) > 4)
    .sort((a, b) => Number(a.slotNumber) - Number(b.slotNumber));

  const blocks = [];

  blocks.push({
    key: 'hero-carousel',
    type: 'hero-carousel',
    label: 'Hero Carousel Banner',
    bannerType: 'homepage-hero',
    slotNumber: null,
    attentionBannerId: '',
    isVisible: true,
    editUrl: 'homepage-banners',
    previewImage: heroImgs[0] || 'assets/images/banners/hero-1.png',
    previewImages: heroImgs.length > 0 ? heroImgs.slice(0, 3) : ['assets/images/banners/hero-1.png'],
    meta: `${heroBanners.length || 1} Active Slide${heroBanners.length === 1 ? '' : 's'}`,
  });

  const effectivePromoImgs = promoImgs.length > 0
    ? promoImgs
    : [
        'assets/images/categories/men1.png',
        'assets/images/categories/men2.png',
        'assets/images/categories/women1.png',
        'assets/images/categories/women2.png',
      ];

  blocks.push({
    key: 'promo-grid',
    type: 'promo-grid',
    label: '4-Card Mini Promo Banners',
    bannerType: 'promo-banner',
    slotNumber: null,
    attentionBannerId: '',
    isVisible: true,
    editUrl: 'homepage-banners',
    previewImage: effectivePromoImgs[0] || '',
    previewImages: effectivePromoImgs.slice(0, 4),
    meta: `${promoBanners.length || 4} Mini Promo Cards`,
  });

  const makeAttBlock = (banner, idx = 0) => {
    const attId = String(banner._id);
    const cardList = Array.isArray(banner.cards) ? banner.cards : [];
    const variant = banner.layoutVariant === '6-image' || cardList.length === 6 ? '6-image' : '4-card';
    const cardImgs = cardList.map((c) => c && c.image).filter(Boolean).slice(0, 6);
    const bgOrTitle = banner.desktopBgImage || banner.titleImage || cardImgs[0] || '';
    const isCustomAtt = attId !== 'default-fresh-drops' && (variant === '6-image' || idx >= 3 || Boolean(banner.isCustom));
    return {
      key: `attention-banner-${attId}`,
      type: 'attention-banner',
      label: banner.name || (variant === '6-image' ? '6-Image Showcase Banner' : 'Attention Banner'),
      bannerType: variant,
      layoutVariant: variant,
      slotNumber: null,
      attentionBannerId: attId,
      isVisible: banner.isActive !== false,
      isCustom: isCustomAtt,
      editUrl: 'attention-banners',
      previewImage: bgOrTitle,
      previewImages: cardImgs.length > 0 ? cardImgs.slice(0, 4) : (bgOrTitle ? [bgOrTitle] : []),
      meta: `${cardList.length || (variant === '6-image' ? 6 : 4)} Card Showcase (${variant})`,
    };
  };

  const makeSecBlock = (sec) => {
    const slot = Number(sec.slotNumber);
    const maxItems = Number(sec.maxItems) || 6;
    const isCustomSec = slot > 4 || Boolean(sec.isCustom);
    let filterSummary = 'Latest Drops';
    if (sec.filterType === 'category' && sec.categorySlug) {
      filterSummary = `Category: ${sec.categorySlug}`;
    } else if (sec.filterType === 'trending') {
      filterSummary = 'Trending';
    } else if (sec.filterType === 'manual') {
      const pinnedCount = Array.isArray(sec.productIds) ? sec.productIds.length : 0;
      filterSummary = `Manual (${pinnedCount} pinned)`;
    }
    return {
      key: `product-section-${slot}`,
      type: 'product-section',
      label: sec.title || `Product Section #${slot}`,
      bannerType: '',
      slotNumber: slot,
      attentionBannerId: '',
      isVisible: sec.isActive !== false,
      isCustom: isCustomSec,
      filterType: sec.filterType || 'latest',
      categorySlug: sec.categorySlug || '',
      maxItems,
      viewAllUrl: String(sec.viewAllUrl || 'categories').replace(/\.html(?=$|[?#])/i, ''),
      editUrl: 'homepage-sections',
      previewImage: '',
      previewImages: [],
      meta: `Slot #${slot} • ${filterSummary} • ${maxItems} items`,
    };
  };

  // Match current storefront interleaving order: Att0, Sec1, Att1, Sec2, Att2, Sec3, Sec4, Att3+, CustomSecs
  if (effectiveAtt[0]) blocks.push(makeAttBlock(effectiveAtt[0], 0));
  if (baseSections[0]) blocks.push(makeSecBlock(baseSections[0]));
  if (effectiveAtt[1]) blocks.push(makeAttBlock(effectiveAtt[1], 1));
  if (baseSections[1]) blocks.push(makeSecBlock(baseSections[1]));
  if (effectiveAtt[2]) blocks.push(makeAttBlock(effectiveAtt[2], 2));
  if (baseSections[2]) blocks.push(makeSecBlock(baseSections[2]));
  if (baseSections[3]) blocks.push(makeSecBlock(baseSections[3]));
  if (effectiveAtt.length > 3) {
    effectiveAtt.slice(3).forEach((extra, i) => blocks.push(makeAttBlock(extra, i + 3)));
  }
  customSections.forEach((extraSec) => blocks.push(makeSecBlock(extraSec)));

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
    if (seen.has(key)) continue;

    // Custom hero-carousel / promo-grid blocks stored directly on homepageLayout
    if (savedItem.isCustom && (savedItem.type === 'hero-carousel' || savedItem.type === 'promo-grid') && savedItem.customConfig) {
      seen.add(key);
      const cfg = savedItem.customConfig || {};
      const promoCards = Array.isArray(cfg.cards) ? cfg.cards.map((c) => c && c.image).filter(Boolean).slice(0, 4) : [];
      const heroSlidesImgs = Array.isArray(cfg.slides) && cfg.slides.length > 0
        ? cfg.slides.map((s) => s && (s.desktopImage || s.mobileImage)).filter(Boolean)
        : [cfg.desktopImage || cfg.mobileImage].filter(Boolean);
      merged.push({
        key,
        type: savedItem.type,
        label: savedItem.label || (savedItem.type === 'hero-carousel' ? 'Custom Hero Banner' : 'Custom 4-Card Promo'),
        bannerType: savedItem.bannerType || '',
        slotNumber: null,
        attentionBannerId: '',
        isVisible: savedItem.isVisible !== false,
        isCustom: true,
        customConfig: cfg,
        editUrl: '',
        previewImage: savedItem.type === 'hero-carousel' ? (heroSlidesImgs[0] || '') : (promoCards[0] || ''),
        previewImages: savedItem.type === 'hero-carousel' ? heroSlidesImgs.slice(0, 3) : promoCards,
        meta: savedItem.type === 'hero-carousel'
          ? `${heroSlidesImgs.length || 1} Custom Slide${heroSlidesImgs.length === 1 ? '' : 's'}`
          : `${promoCards.length || 4} Custom Promo Cards`,
      });
      continue;
    }

    const liveMatch = liveByKey.get(key);
    if (!liveMatch) continue; // Deleted banner drops cleanly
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

function extractPromoBadgeSettings(settings) {
  const hasEnabled = settings && typeof settings.promoBadgeEnabled === 'boolean';
  const hasText = settings && typeof settings.promoBadgeText === 'string';
  const hasLink = settings && typeof settings.promoBadgeLink === 'string';
  return {
    promoBadgeEnabled: hasEnabled ? settings.promoBadgeEnabled : true,
    promoBadgeText: hasText ? settings.promoBadgeText : 'Upto 20% Off on Selected Products',
    promoBadgeLink: hasLink ? settings.promoBadgeLink.trim() : '',
  };
}

module.exports = {
  buildLiveHomepageBlocks,
  resolveHomepageLayout,
  extractPromoBadgeSettings,
};
