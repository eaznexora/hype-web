const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Banner = require('../models/Banner');
const AttentionBanner = require('../models/AttentionBanner');
const HomepageSection = require('../models/HomepageSection');
const Review = require('../models/Review');
const { protectAuth, optionalAuth } = require('../middleware/auth');
const {
  buildCategoryTree,
  collectDescendantIds,
  buildCategoryBreadcrumbs,
  compareCategories,
} = require('../utils/categoryTree');

// GET /api/categories — Returns active categories (flat + nested 3-level tree) and Level-1 desktop navbar items
router.get('/categories', async (req, res, next) => {
  try {
    const rawActiveCategories = await Category.find({ isActive: { $ne: false } })
      .sort({ level: 1, displayOrder: 1, desktopNavOrder: 1, name: 1 })
      .lean();

    const rawActiveIdSet = new Set(rawActiveCategories.map((c) => String(c._id)));
    const allCategories = rawActiveCategories.filter(
      (c) =>
        (!c.parent || rawActiveIdSet.has(String(c.parent))) &&
        (!Array.isArray(c.ancestors) || c.ancestors.every((aid) => rawActiveIdSet.has(String(aid))))
    );

    const tree = buildCategoryTree(allCategories);

    const desktopNav = allCategories
      .filter((c) => c.showInDesktopNav && (c.level === 1 || !c.parent))
      .sort((a, b) => (a.desktopNavOrder || 99) - (b.desktopNavOrder || 99))
      .slice(0, 6)
      .map((navCat) => {
        const treeNode = tree.find((t) => t._id.toString() === navCat._id.toString());
        return treeNode || { ...navCat, children: [] };
      });

    const allCategoriesNav = tree
      .filter((c) => c.showInAllCategories !== false)
      .sort((a, b) => {
        const oa = Number.isFinite(Number(a.allCategoriesOrder)) ? Number(a.allCategoriesOrder) : 999;
        const ob = Number.isFinite(Number(b.allCategoriesOrder)) ? Number(b.allCategoriesOrder) : 999;
        if (oa !== ob) return oa - ob;
        return compareCategories(a, b);
      });

    res.json({
      success: true,
      count: allCategories.length,
      desktopNav,
      allCategoriesNav,
      tree,
      all: allCategories,
      data: allCategories,
      categories: allCategories,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/categories/tree — Returns explicit 3-level nested tree
router.get('/categories/tree', async (req, res, next) => {
  try {
    const rawActiveCategories = await Category.find({ isActive: { $ne: false } })
      .sort({ level: 1, displayOrder: 1, desktopNavOrder: 1, name: 1 })
      .lean();

    const rawActiveIdSet = new Set(rawActiveCategories.map((c) => String(c._id)));
    const allCategories = rawActiveCategories.filter(
      (c) =>
        (!c.parent || rawActiveIdSet.has(String(c.parent))) &&
        (!Array.isArray(c.ancestors) || c.ancestors.every((aid) => rawActiveIdSet.has(String(aid))))
    );

    const tree = buildCategoryTree(allCategories);
    const desktopNav = tree
      .filter((c) => c.showInDesktopNav)
      .sort((a, b) => (a.desktopNavOrder || 99) - (b.desktopNavOrder || 99))
      .slice(0, 6);

    const allCategoriesNav = tree
      .filter((c) => c.showInAllCategories !== false)
      .sort((a, b) => {
        const oa = Number.isFinite(Number(a.allCategoriesOrder)) ? Number(a.allCategoriesOrder) : 999;
        const ob = Number.isFinite(Number(b.allCategoriesOrder)) ? Number(b.allCategoriesOrder) : 999;
        if (oa !== ob) return oa - ob;
        return compareCategories(a, b);
      });

    res.json({
      success: true,
      count: tree.length,
      tree,
      desktopNav,
      allCategoriesNav,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/categories/:slug — Returns category details, breadcrumbs, parent, and direct active children
router.get('/categories/:slug', async (req, res, next) => {
  try {
    const rawSlug = String(req.params.slug || '').trim();
    const isObjectId = mongoose.Types.ObjectId.isValid(rawSlug);
    const rawActiveCategories = await Category.find({ isActive: { $ne: false } })
      .sort({ level: 1, displayOrder: 1, name: 1 })
      .lean();

    const rawActiveIdSet = new Set(rawActiveCategories.map((c) => String(c._id)));
    const allCategories = rawActiveCategories.filter(
      (c) =>
        (!c.parent || rawActiveIdSet.has(String(c.parent))) &&
        (!Array.isArray(c.ancestors) || c.ancestors.every((aid) => rawActiveIdSet.has(String(aid))))
    );

    const catDoc = allCategories.find(
      (c) =>
        (c.slug && c.slug.toLowerCase() === rawSlug.toLowerCase()) ||
        (isObjectId && c._id.toString() === rawSlug)
    );

    if (!catDoc) {
      return res.status(404).json({
        success: false,
        error: 'Category not found',
      });
    }

    const catIdStr = catDoc._id.toString();
    const parent = catDoc.parent
      ? allCategories.find((c) => c._id.toString() === catDoc.parent.toString()) || null
      : null;

    const children = allCategories
      .filter((c) => c.parent && c.parent.toString() === catIdStr)
      .sort(compareCategories);

    const breadcrumbs = buildCategoryBreadcrumbs(catDoc, allCategories);

    res.json({
      success: true,
      data: catDoc,
      category: catDoc,
      parent,
      children,
      breadcrumbs,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/products — Supports ?category=<slug> (descendant-aware), ?subcategory=, ?subSubcategory=, ?search=, ?sort=
router.get('/products', async (req, res, next) => {
  try {
    const { category, subcategory, subSubcategory, search, sort, featured, page, limit } = req.query;
    const filter = { isActive: { $ne: false }, isVisible: { $ne: false } };
    const andClauses = [];

    if (featured === 'true' || featured === '1') {
      filter.featured = true;
    }

    const allActiveCats = (category || subcategory || subSubcategory || search)
      ? await Category.find({ isActive: { $ne: false } }).lean()
      : [];

    // Filter by Category slug/id across all descendant levels
    if (category) {
      const targetSlug = category.toLowerCase().trim();
      const catDoc = allActiveCats.find(
        (c) =>
          (c.slug && c.slug.toLowerCase() === targetSlug) ||
          (mongoose.Types.ObjectId.isValid(category) && c._id.toString() === category)
      );
      if (catDoc) {
        const descendantIds = collectDescendantIds(catDoc, allActiveCats);
        andClauses.push({
          $or: [
            { category: { $in: descendantIds } },
            { subcategory: { $in: descendantIds } },
            { subSubcategory: { $in: descendantIds } },
          ],
        });
      } else {
        return res.json({
          success: true,
          count: 0,
          products: [],
          data: [],
        });
      }
    }

    // Explicit Subcategory filter (includes its Level-3 descendants)
    if (subcategory) {
      const subSlug = subcategory.toLowerCase().trim();
      const subDoc = allActiveCats.find(
        (c) =>
          (c.slug && c.slug.toLowerCase() === subSlug) ||
          (mongoose.Types.ObjectId.isValid(subcategory) && c._id.toString() === subcategory)
      );
      if (!subDoc) {
        return res.json({ success: true, count: 0, products: [], data: [] });
      }
      const subDescIds = collectDescendantIds(subDoc, allActiveCats);
      andClauses.push({
        $or: [
          { subcategory: { $in: subDescIds } },
          { subSubcategory: { $in: subDescIds } },
          { category: { $in: subDescIds } },
        ],
      });
    }

    // Explicit Sub-Subcategory filter
    if (subSubcategory) {
      const l3Slug = subSubcategory.toLowerCase().trim();
      const l3Doc = allActiveCats.find(
        (c) =>
          (c.slug && c.slug.toLowerCase() === l3Slug) ||
          (mongoose.Types.ObjectId.isValid(subSubcategory) && c._id.toString() === subSubcategory)
      );
      if (!l3Doc) {
        return res.json({ success: true, count: 0, products: [], data: [] });
      }
      andClauses.push({ subSubcategory: l3Doc._id });
    }

    // Deep Multi-Field Keyword Search across products, categories (all levels), variants, and SEO
    let matchingCategories = [];
    if (search) {
      const q = search.trim();
      const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escapedQ, 'i');

      const catMatches = allActiveCats.filter(
        (c) => regex.test(c.name || '') || regex.test(c.slug || '')
      );

      matchingCategories = catMatches.map((c) => ({
        _id: c._id,
        name: c.name,
        slug: c.slug,
        level: c.level || 1,
        cardImage: c.cardImage || '',
      }));

      const matchedCatIdSet = new Set();
      catMatches.forEach((m) => {
        collectDescendantIds(m, allActiveCats).forEach((dId) => matchedCatIdSet.add(dId.toString()));
      });
      const catIds = Array.from(matchedCatIdSet).map((id) => new mongoose.Types.ObjectId(id));

      const searchConditions = [
        { name: regex },
        { slug: regex },
        { description: regex },
        { badge: regex },
        { 'seo.keywords': regex },
        { 'seo.metaTitle': regex },
        { 'seo.metaDescription': regex },
        { 'colorVariants.name': regex },
        { sizeVariants: regex },
        { 'features.label': regex },
      ];

      if (catIds.length > 0) {
        searchConditions.push(
          { category: { $in: catIds } },
          { subcategory: { $in: catIds } },
          { subSubcategory: { $in: catIds } }
        );
      }

      andClauses.push({ $or: searchConditions });
    }

    if (andClauses.length === 1) {
      const single = andClauses[0];
      if (single.$or) {
        filter.$or = single.$or;
      } else {
        Object.assign(filter, single);
      }
    } else if (andClauses.length > 1) {
      filter.$and = andClauses;
    }

    // Sorting
    let sortOption = { createdAt: -1 }; // default newest
    if (sort === 'price_asc') {
      sortOption = { price: 1 };
    } else if (sort === 'price_desc') {
      sortOption = { price: -1 };
    } else if (sort === 'newest') {
      sortOption = { createdAt: -1 };
    } else if (sort === 'trending') {
      sortOption = { soldCount: -1, ratingAverage: -1 };
    }

    const SLIM_FIELDS = 'name slug price originalPrice mrp discount images sizes sizeVariants sizePricing colors colorVariants category subcategory subSubcategory stock stockStatus badge featured createdAt';
    const hasPagination = page !== undefined || limit !== undefined;

    if (hasPagination) {
      const pageNum = Math.max(1, parseInt(page || '1', 10) || 1);
      const limitNum = Math.min(50, Math.max(1, parseInt(limit || '12', 10) || 12));
      const skip = (pageNum - 1) * limitNum;

      const [total, products] = await Promise.all([
        Product.countDocuments(filter),
        Product.find(filter)
          .select(SLIM_FIELDS)
          .populate('category', 'name slug level parent cardImage')
          .populate('subcategory', 'name slug level parent cardImage')
          .populate('subSubcategory', 'name slug level parent cardImage')
          .sort(sortOption)
          .skip(skip)
          .limit(limitNum)
          .lean(),
      ]);

      const totalPages = Math.ceil(total / limitNum) || 1;
      return res.json({
        success: true,
        count: products.length,
        products,
        data: products,
        matchingCategories,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages,
          hasMore: pageNum < totalPages,
        },
      });
    }

    const products = await Product.find(filter)
      .select(SLIM_FIELDS)
      .populate('category', 'name slug level parent cardImage')
      .populate('subcategory', 'name slug level parent cardImage')
      .populate('subSubcategory', 'name slug level parent cardImage')
      .sort(sortOption)
      .lean();

    res.json({
      success: true,
      count: products.length,
      matchingCategories,
      data: products,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/products/:slug — Returns full product details with 3-level category refs and prioritized related products
router.get('/products/:slug', async (req, res, next) => {
  try {
    const { slug } = req.params;
    const isObjectId = mongoose.Types.ObjectId.isValid(slug);
    const query = {
      $or: [
        { slug: slug.toLowerCase().trim() },
        ...(isObjectId ? [{ _id: slug }] : []),
      ],
      isActive: { $ne: false },
      isVisible: { $ne: false },
    };

    const product = await Product.findOne(query)
      .populate('category', 'name slug level parent cardImage')
      .populate('subcategory', 'name slug level parent cardImage')
      .populate('subSubcategory', 'name slug level parent cardImage');

    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found',
      });
    }

    // Prioritize related products: same subSubcategory -> same subcategory -> same category
    const baseFilter = {
      _id: { $ne: product._id },
      isActive: { $ne: false },
      isVisible: { $ne: false },
    };
    const seenIds = new Set();
    const related = [];

    const appendRelated = async (matchClause) => {
      if (related.length >= 4) return;
      const rows = await Product.find({
        ...baseFilter,
        ...matchClause,
        ...(seenIds.size > 0 ? { _id: { $nin: [product._id, ...Array.from(seenIds)] } } : {}),
      })
        .limit(4 - related.length)
        .populate('category', 'name slug')
        .populate('subcategory', 'name slug')
        .populate('subSubcategory', 'name slug');
      rows.forEach((r) => {
        const rid = r._id.toString();
        if (!seenIds.has(rid)) {
          seenIds.add(rid);
          related.push(r);
        }
      });
    };

    if (product.subSubcategory && product.subSubcategory._id) {
      await appendRelated({ subSubcategory: product.subSubcategory._id });
    }
    if (product.subcategory && product.subcategory._id) {
      await appendRelated({ subcategory: product.subcategory._id });
    }
    if (product.category && product.category._id) {
      await appendRelated({ category: product.category._id });
    }

    res.json({
      success: true,
      data: product,
      related,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/banners — Public Storefront Banners
router.get('/banners', async (req, res, next) => {
  try {
    const { type = 'homepage-hero' } = req.query;
    const cleanInternalUrl = (u, fallback = 'categories') => {
      const s = String(u || fallback).trim();
      if (!s) return fallback;
      if (/^https?:\/\//i.test(s) && !s.includes('hypebyhorologeroyale.com') && !s.includes('horologeroyale.com')) return s;
      return s.replace(/\/index\.html(?=$|[?#])/i, '/').replace(/^index\.html(?=$|[?#])/i, './').replace(/\.html(?=$|[?#])/i, '');
    };
    const filter = { type, isActive: true };
    let banners = await Banner.find(filter).sort({ slotNumber: 1 }).lean();
    if (type === 'homepage-hero' && banners.length === 0) {
      banners = [
        {
          _id: 'default-hero-1',
          type: 'homepage-hero',
          slotNumber: 1,
          desktopImage: 'assets/images/banners/hero-1.png',
          mobileImage: 'assets/images/banners/hero-1.png',
          redirectUrl: 'categories',
          isActive: { $ne: false },
      isVisible: { $ne: false },
        },
      ];
    } else if (type === 'promo-banner' && banners.length === 0) {
      banners = [
        {
          _id: 'default-promo-1',
          type: 'promo-banner',
          slotNumber: 1,
          desktopImage: 'assets/images/categories/men1.png',
          mobileImage: 'assets/images/categories/men1.png',
          redirectUrl: 'categories?cat=men',
          isActive: { $ne: false },
      isVisible: { $ne: false },
        },
        {
          _id: 'default-promo-2',
          type: 'promo-banner',
          slotNumber: 2,
          desktopImage: 'assets/images/categories/men2.png',
          mobileImage: 'assets/images/categories/men2.png',
          redirectUrl: 'categories?cat=men',
          isActive: { $ne: false },
      isVisible: { $ne: false },
        },
        {
          _id: 'default-promo-3',
          type: 'promo-banner',
          slotNumber: 3,
          desktopImage: 'assets/images/categories/women1.png',
          mobileImage: 'assets/images/categories/women1.png',
          redirectUrl: 'categories?cat=women',
          isActive: { $ne: false },
      isVisible: { $ne: false },
        },
        {
          _id: 'default-promo-4',
          type: 'promo-banner',
          slotNumber: 4,
          desktopImage: 'assets/images/categories/women2.png',
          mobileImage: 'assets/images/categories/women2.png',
          redirectUrl: 'categories?cat=women',
          isActive: { $ne: false },
      isVisible: { $ne: false },
        },
      ];
    } else if (type === 'all-categories-hero' && banners.length === 0) {
      banners = [
        {
          _id: 'default-all-cat-hero',
          type: 'all-categories-hero',
          slotNumber: 1,
          desktopImage: 'assets/images/banners/hero-1.png',
          mobileImage: 'assets/images/banners/hero-1.png',
          redirectUrl: 'categories',
          isActive: { $ne: false },
      isVisible: { $ne: false },
        },
      ];
    }
    banners = banners.map((b) => ({
      ...b,
      redirectUrl: cleanInternalUrl(b.redirectUrl, 'categories'),
    }));
    res.json({
      success: true,
      count: banners.length,
      data: banners,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/attention-banners — Public Storefront Attention Banners
router.get('/attention-banners', async (req, res, next) => {
  try {
    const cleanInternalUrl = (u, fallback = 'categories') => {
      const s = String(u || fallback).trim();
      if (!s) return fallback;
      if (/^https?:\/\//i.test(s) && !s.includes('hypebyhorologeroyale.com') && !s.includes('horologeroyale.com')) return s;
      return s.replace(/\/index\.html(?=$|[?#])/i, '/').replace(/^index\.html(?=$|[?#])/i, './').replace(/\.html(?=$|[?#])/i, '');
    };
    let banners = await AttentionBanner.find({ isActive: true })
      .sort({ displayOrder: 1, createdAt: 1 })
      .lean();

    if (banners.length === 0) {
      banners = [
        {
          _id: 'default-fresh-drops',
          name: 'Fresh Drops',
          titleImage: 'assets/images/FRESHDROP.png',
          desktopBgImage: 'assets/images/banners/freshdrop-background.jpg',
          mobileBgImage: 'assets/images/banners/freshdrop-background.jpg',
          displayOrder: 1,
          isActive: { $ne: false },
      isVisible: { $ne: false },
          cards: [
            { slot: 1, image: 'assets/images/fd-1.png', redirectUrl: 'categories?cat=sneakers' },
            { slot: 2, image: 'assets/images/fd-2.png', redirectUrl: 'categories?cat=perfumes' },
            { slot: 3, image: 'assets/images/fd-3.png', redirectUrl: 'categories?cat=fitness-wearables' },
            { slot: 4, image: 'assets/images/fd-4.png', redirectUrl: 'categories' },
          ],
        },
      ];
    }

    banners = banners.map((b) => ({
      ...b,
      cards: Array.isArray(b.cards)
        ? b.cards.map((c) => ({ ...c, redirectUrl: cleanInternalUrl(c && c.redirectUrl, 'categories') }))
        : b.cards,
    }));

    res.json({
      success: true,
      count: banners.length,
      data: banners,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/homepage-sections — Public Storefront 4 Alternating Product Sections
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
        viewAllUrl: 'categories',
        isActive: { $ne: false },
      isVisible: { $ne: false },
      },
      {
        slotNumber: 2,
        title: 'Trending Drops',
        filterType: 'trending',
        categorySlug: '',
        productIds: [],
        maxItems: 6,
        viewAllUrl: 'categories',
        isActive: { $ne: false },
      isVisible: { $ne: false },
      },
      {
        slotNumber: 3,
        title: 'Streetwear Picks',
        filterType: 'category',
        categorySlug: 'clothing',
        productIds: [],
        maxItems: 6,
        viewAllUrl: 'categories?cat=clothing',
        isActive: { $ne: false },
      isVisible: { $ne: false },
      },
      {
        slotNumber: 4,
        title: 'Best Sellers',
        filterType: 'latest',
        categorySlug: '',
        productIds: [],
        maxItems: 6,
        viewAllUrl: 'categories',
        isActive: { $ne: false },
      isVisible: { $ne: false },
      },
    ];

    const dbSections = await HomepageSection.find().lean();
    const dbMap = new Map(dbSections.map((s) => [Number(s.slotNumber), s]));

    const baseSections = [1, 2, 3, 4].map((slot) => {
      const fromDb = dbMap.get(slot);
      if (fromDb) return fromDb;
      return defaultSections[slot - 1];
    });
    const customSections = dbSections
      .filter((s) => Number(s.slotNumber) > 4)
      .sort((a, b) => Number(a.slotNumber) - Number(b.slotNumber));

    const mergedSections = [...baseSections, ...customSections];

    // Populate matching products for each section
    const resolvedSections = await Promise.all(
      mergedSections.map(async (sec) => {
        if (!sec.isActive) {
          return { ...sec, products: [] };
        }

        const limit = Math.min(Math.max(sec.maxItems || 6, 1), 12);
        let products = [];

        if (sec.filterType === 'trending') {
          products = await Product.find({
            isActive: { $ne: false },
      isVisible: { $ne: false },
            badge: { $regex: /trending/i },
          })
            .populate('category', 'name slug')
            .sort({ soldCount: -1, createdAt: -1 })
            .limit(limit)
            .lean();

          if (products.length < limit) {
            const existingIds = products.map((p) => p._id);
            const extra = await Product.find({
              isActive: { $ne: false },
      isVisible: { $ne: false },
              _id: { $nin: existingIds },
            })
              .populate('category', 'name slug')
              .sort({ createdAt: -1 })
              .limit(limit - products.length)
              .lean();
            products = [...products, ...extra];
          }
        } else if (sec.filterType === 'category' && sec.categorySlug) {
          const cat = await Category.findOne({
            slug: sec.categorySlug.toLowerCase().trim(),
          }).lean();

          if (cat) {
            products = await Product.find({
              category: cat._id,
              isActive: { $ne: false },
      isVisible: { $ne: false },
            })
              .populate('category', 'name slug')
              .sort({ createdAt: -1 })
              .limit(limit)
              .lean();
          }

          if (products.length === 0) {
            products = await Product.find({ isActive: true })
              .populate('category', 'name slug')
              .sort({ createdAt: -1 })
              .limit(limit)
              .lean();
          }
        } else if (sec.filterType === 'manual' && Array.isArray(sec.productIds) && sec.productIds.length > 0) {
          const list = await Product.find({
            _id: { $in: sec.productIds },
            isActive: { $ne: false },
      isVisible: { $ne: false },
          })
            .populate('category', 'name slug')
            .lean();

          const productMap = new Map(list.map((p) => [p._id.toString(), p]));
          products = sec.productIds
            .map((id) => productMap.get(id ? id.toString() : ''))
            .filter(Boolean)
            .slice(0, limit);

          if (products.length === 0) {
            products = await Product.find({ isActive: true })
              .populate('category', 'name slug')
              .sort({ createdAt: -1 })
              .limit(limit)
              .lean();
          }
        } else {
          // 'latest' or default
          products = await Product.find({ isActive: true })
            .populate('category', 'name slug')
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean();
        }

        // Prioritize manual / pinned productIds at the top of the section (regardless of filter type)
        if (Array.isArray(sec.productIds) && sec.productIds.length > 0) {
          const manualDocs = await Product.find({
            _id: { $in: sec.productIds },
            isActive: { $ne: false },
      isVisible: { $ne: false },
          })
            .populate('category', 'name slug')
            .lean();

          const manualMap = new Map(manualDocs.map((p) => [p._id.toString(), p]));
          const manualList = sec.productIds
            .map((id) => manualMap.get(id ? id.toString() : ''))
            .filter(Boolean);

          if (manualList.length > 0) {
            const manualIdSet = new Set(manualList.map((p) => p._id.toString()));
            const rest = products.filter((p) => !manualIdSet.has(p._id.toString()));
            products = [...manualList, ...rest].slice(0, limit);
          }
        }

        const rawViewAll = String(sec.viewAllUrl || 'categories').trim();
        const cleanViewAll = (/^https?:\/\//i.test(rawViewAll) && !rawViewAll.includes('horologeroyale.com'))
          ? rawViewAll
          : rawViewAll.replace(/\/index\.html(?=$|[?#])/i, '/').replace(/^index\.html(?=$|[?#])/i, './').replace(/\.html(?=$|[?#])/i, '');

        return {
          ...sec,
          viewAllUrl: cleanViewAll || 'categories',
          products,
        };
      })
    );

    res.json({
      success: true,
      count: resolvedSections.length,
      data: resolvedSections,
    });
  } catch (error) {
    next(error);
  }
});

// Helper: Resolve active visible product by slug or ObjectId for reviews
async function resolveProductForReviews(slugOrId) {
  const raw = String(slugOrId || '').trim();
  if (!raw) return null;
  const filter = mongoose.Types.ObjectId.isValid(raw)
    ? { $or: [{ slug: raw.toLowerCase() }, { _id: raw }], isActive: { $ne: false }, isVisible: { $ne: false } }
    : { slug: raw.toLowerCase(), isActive: { $ne: false }, isVisible: { $ne: false } };
  return Product.findOne(filter).select('_id name slug').lean();
}

function serializePublicReview(reviewDoc, currentUserId) {
  const ownerId = reviewDoc.userId ? String(reviewDoc.userId) : '';
  return {
    _id: reviewDoc._id,
    productId: reviewDoc.productId,
    productSlug: reviewDoc.productSlug,
    userId: reviewDoc.userId,
    userName: reviewDoc.userName || 'HYPE Customer',
    rating: Number(reviewDoc.rating) || 5,
    comment: reviewDoc.comment || '',
    createdAt: reviewDoc.createdAt,
    isOwner: Boolean(currentUserId && ownerId && ownerId === String(currentUserId)),
  };
}

// GET /api/products/:slug/reviews — Public visible reviews + live computed stats
router.get('/products/:slug/reviews', optionalAuth, async (req, res, next) => {
  try {
    const product = await resolveProductForReviews(req.params.slug);
    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found',
      });
    }

    const currentUserId = req.user ? req.user._id : null;
    const [reviews, stats] = await Promise.all([
      Review.find({ productId: product._id, isHidden: { $ne: true } })
        .sort({ createdAt: -1 })
        .lean(),
      Review.computeProductStats(product._id),
    ]);

    return res.json({
      success: true,
      reviews: reviews.map((r) => serializePublicReview(r, currentUserId)),
      stats,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/products/:slug/reviews — Authenticated customer submits a product review
router.post('/products/:slug/reviews', protectAuth, async (req, res, next) => {
  try {
    const product = await resolveProductForReviews(req.params.slug);
    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found',
      });
    }

    const rating = parseInt(req.body && req.body.rating, 10);
    const comment = String((req.body && req.body.comment) || '').trim();

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({
        success: false,
        error: 'Please select a star rating between 1 and 5.',
      });
    }

    if (comment.length < 2 || comment.length > 2000) {
      return res.status(400).json({
        success: false,
        error: 'Review comment must be between 2 and 2000 characters.',
      });
    }

    const derivedName =
      (req.user.name && String(req.user.name).trim()) ||
      (req.user.email ? String(req.user.email).split('@')[0] : '') ||
      'HYPE Customer';

    const created = await Review.create({
      productId: product._id,
      productSlug: product.slug || String(product._id),
      userId: req.user._id,
      userName: derivedName,
      userEmail: req.user.email || '',
      rating,
      comment,
      isHidden: false,
    });

    const stats = await Review.computeProductStats(product._id);

    return res.status(201).json({
      success: true,
      message: 'Thank you! Your review has been posted.',
      review: serializePublicReview(created.toObject(), req.user._id),
      stats,
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/reviews/:reviewId — Authenticated customer deletes only their own review
router.delete('/reviews/:reviewId', protectAuth, async (req, res, next) => {
  try {
    const { reviewId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(reviewId)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid review ID.',
      });
    }

    const review = await Review.findById(reviewId);
    if (!review) {
      return res.status(404).json({
        success: false,
        error: 'Review not found.',
      });
    }

    if (String(review.userId) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        error: 'You can only delete your own reviews.',
      });
    }

    const productId = review.productId;
    await review.deleteOne();
    const stats = await Review.computeProductStats(productId);

    return res.json({
      success: true,
      message: 'Your review has been deleted.',
      stats,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
