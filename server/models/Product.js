const mongoose = require('mongoose');

const featureBadgeSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: true },
    label: { type: String, default: '', trim: true },
    icon: { type: String, default: 'cotton', trim: true }, // 'cotton' | 'fit' | 'wash' | 'comfort'
  },
  { _id: false }
);

const seoSchema = new mongoose.Schema(
  {
    metaTitle: {
      type: String,
      default: '',
      trim: true,
      maxlength: [100, 'Meta title should not exceed 100 characters'],
    },
    metaDescription: {
      type: String,
      default: '',
      trim: true,
      maxlength: [320, 'Meta description should not exceed 320 characters'],
    },
    keywords: {
      type: [String],
      default: [],
    },
    ogImage: {
      type: String,
      default: '',
      trim: true,
    },
    canonicalUrl: {
      type: String,
      default: '',
      trim: true,
    },
    noIndex: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
    },
    slug: {
      type: String,
      required: [true, 'Product slug is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    seo: {
      type: seoSchema,
      default: () => ({
        metaTitle: '',
        metaDescription: '',
        keywords: [],
        ogImage: '',
        canonicalUrl: '',
        noIndex: false,
      }),
    },
    description: {
      type: String,
      default: '',
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Product category is required'],
    },
    subcategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      default: null,
    },
    subSubcategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      default: null,
    },
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: 0,
    },
    originalPrice: {
      type: Number,
      default: null,
      min: 0,
    },
    badge: {
      type: String,
      default: '',
      trim: true,
    },
    images: {
      type: [String],
      default: () => ['assets/images/logo.png'],
    },
    colorVariants: [
      {
        name: { type: String, required: true },
        hex: { type: String, required: true },
      },
    ],
    sizeVariants: {
      type: [String],
      default: [],
    },
    sizePricing: {
      type: [
        new mongoose.Schema(
          {
            size: { type: String, required: true, trim: true },
            sellingPrice: { type: Number, default: null, min: 0 },
            mrp: { type: Number, default: null, min: 0 },
            stock: { type: Number, default: null, min: 0 },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    features: {
      type: [featureBadgeSchema],
      default: [
        { enabled: true, label: 'Premium Cotton', icon: 'cotton' },
        { enabled: true, label: 'Oversized Fit', icon: 'fit' },
        { enabled: true, label: 'Easy Wash', icon: 'wash' },
        { enabled: true, label: 'Pure Comfort', icon: 'comfort' },
      ],
    },
    isTrending: {
      type: Boolean,
      default: false,
    },
    ratingAverage: {
      type: Number,
      default: 4.5,
      min: 0,
      max: 5,
    },
    ratingCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    soldCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    ratingBreakdown: {
      5: { type: Number, default: 0 },
      4: { type: Number, default: 0 },
      3: { type: Number, default: 0 },
      2: { type: Number, default: 0 },
      1: { type: Number, default: 0 },
    },
    stock: {
      type: Number,
      default: 50,
      min: 0,
    },
    status: {
      type: String,
      default: 'active',
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isVisible: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// Pre-validate hook to ensure unique slug and default HYPE logo image fallback
productSchema.pre('validate', function (next) {
  if (!this.slug && this.name) {
    this.slug = this.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }
  if (!Array.isArray(this.images) || this.images.length === 0) {
    this.images = ['assets/images/logo.png'];
  }
  next();
});

// Virtual for discount percentage
productSchema.virtual('discountPercentage').get(function () {
  if (this.originalPrice && this.originalPrice > this.price) {
    return Math.round(((this.originalPrice - this.price) / this.originalPrice) * 100);
  }
  return 0;
});

productSchema.index({ category: 1, createdAt: -1 });
productSchema.index({ subcategory: 1, createdAt: -1 });
productSchema.index({ subSubcategory: 1, createdAt: -1 });
productSchema.index({ featured: 1, createdAt: -1 });
productSchema.index({ slug: 1 });
productSchema.index({ price: 1 });

productSchema.set('toJSON', { virtuals: true });
productSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Product', productSchema);
