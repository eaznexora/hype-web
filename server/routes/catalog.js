const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Banner = require('../models/Banner');
const AttentionBanner = require('../models/AttentionBanner');
const HomepageSection = require('../models/HomepageSection');

// GET /api/categories — Returns active categories and the 6 desktop navbar categories
router.get('/categories', async (req, res, next) => {
  try {
    const allCategories = await Category.find({ isActive: { $ne: false } })
      .sort({ desktopNavOrder: 1, name: 1 })
      .lean();

    const desktopNav = allCategories
      .filter((c) => c.showInDesktopNav)
      .sort((a, b) => (a.desktopNavOrder || 99) - (b.desktopNavOrder || 99))
      .slice(0, 6);

    res.json({
      success: true,
      count: allCategories.length,
      desktopNav,
      all: allCategories,
      data: allCategories,
      categories: allCategories,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/products — Supports ?category=<slug>, ?search=<query>, and ?sort=price_asc | price_desc | newest | trending
router.get('/products', async (req, res, next) => {
  try {
    const { category, search, sort, featured, page, limit } = req.query;
    const filter = { isActive: { $ne: false }, isVisible: { $ne: false } };

    if (featured === 'true' || featured === '1') {
      filter.featured = true;
    }

    // Filter by Category slug
    if (category) {
      const catDoc = await Category.findOne({ slug: category.toLowerCase().trim() });
      if (catDoc) {
        filter.category = catDoc._id;
      } else {
        return res.json({
          success: true,
          count: 0,
          data: [],
        });
      }
    }

    // Deep Multi-Field Keyword Search across products, categories, variants, and SEO
    let matchingCategories = [];
    if (search) {
      const q = search.trim();
      const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escapedQ, 'i');

      // Find matching categories by name or slug
      const catMatches = await Category.find({
        isActive: { $ne: false },
        $or: [
          { name: regex },
          { slug: regex },
        ],
      }).select('_id name slug image').lean();

      matchingCategories = catMatches;
      const catIds = catMatches.map((c) => c._id);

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
        searchConditions.push({ category: { $in: catIds } });
      }

      if (filter.category) {
        filter.$and = [{ category: filter.category }, { $or: searchConditions }];
        delete filter.category;
      } else {
        filter.$or = searchConditions;
      }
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

    const SLIM_FIELDS = 'name slug price originalPrice mrp discount images sizes sizeVariants colors colorVariants category stock stockStatus badge featured createdAt';
    const hasPagination = page !== undefined || limit !== undefined;

    if (hasPagination) {
      const pageNum = Math.max(1, parseInt(page || '1', 10) || 1);
      const limitNum = Math.min(50, Math.max(1, parseInt(limit || '12', 10) || 12));
      const skip = (pageNum - 1) * limitNum;

      const [total, products] = await Promise.all([
        Product.countDocuments(filter),
        Product.find(filter)
          .select(SLIM_FIELDS)
          .populate('category', 'name slug image')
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
      .populate('category', 'name slug image')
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

// GET /api/products/:slug — Returns full product details by slug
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
      .populate('category', 'name slug image');

    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found',
      });
    }

    // Find related products in the same category
    const related = await Product.find({
      category: product.category._id,
      _id: { $ne: product._id },
      isActive: { $ne: false },
      isVisible: { $ne: false },
    })
      .limit(4)
      .populate('category', 'name slug');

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
          redirectUrl: 'categories.html',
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
          redirectUrl: 'categories.html?cat=men',
          isActive: { $ne: false },
      isVisible: { $ne: false },
        },
        {
          _id: 'default-promo-2',
          type: 'promo-banner',
          slotNumber: 2,
          desktopImage: 'assets/images/categories/men2.png',
          mobileImage: 'assets/images/categories/men2.png',
          redirectUrl: 'categories.html?cat=men',
          isActive: { $ne: false },
      isVisible: { $ne: false },
        },
        {
          _id: 'default-promo-3',
          type: 'promo-banner',
          slotNumber: 3,
          desktopImage: 'assets/images/categories/women1.png',
          mobileImage: 'assets/images/categories/women1.png',
          redirectUrl: 'categories.html?cat=women',
          isActive: { $ne: false },
      isVisible: { $ne: false },
        },
        {
          _id: 'default-promo-4',
          type: 'promo-banner',
          slotNumber: 4,
          desktopImage: 'assets/images/categories/women2.png',
          mobileImage: 'assets/images/categories/women2.png',
          redirectUrl: 'categories.html?cat=women',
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
          redirectUrl: 'categories.html',
          isActive: { $ne: false },
      isVisible: { $ne: false },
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

// GET /api/attention-banners — Public Storefront Attention Banners
router.get('/attention-banners', async (req, res, next) => {
  try {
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
        viewAllUrl: 'categories.html',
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
        viewAllUrl: 'categories.html',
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
        viewAllUrl: 'categories.html?cat=clothing',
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
        viewAllUrl: 'categories.html',
        isActive: { $ne: false },
      isVisible: { $ne: false },
      },
    ];

    const dbSections = await HomepageSection.find().lean();
    const dbMap = new Map(dbSections.map((s) => [s.slotNumber, s]));

    const mergedSections = [1, 2, 3, 4].map((slot) => {
      const fromDb = dbMap.get(slot);
      if (fromDb) return fromDb;
      return defaultSections[slot - 1];
    });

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

        return {
          ...sec,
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

module.exports = router;
