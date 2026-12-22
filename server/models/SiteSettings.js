const mongoose = require('mongoose');

const homepageLayoutItemSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    type: {
      type: String,
      required: true,
      enum: ['hero-carousel', 'promo-grid', 'attention-banner', 'product-section'],
    },
    label: { type: String, default: '', trim: true },
    order: { type: Number, required: true, min: 0 },
    isVisible: { type: Boolean, default: true },
    attentionBannerId: { type: String, default: '', trim: true },
    bannerType: { type: String, default: '', trim: true },
    slotNumber: { type: Number, default: null },
    isCustom: { type: Boolean, default: false },
    customConfig: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const siteSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'global',
      unique: true,
    },
    homepageLayout: {
      type: [homepageLayoutItemSchema],
      default: [],
    },
    promoBadgeEnabled: {
      type: Boolean,
      default: true,
    },
    promoBadgeText: {
      type: String,
      default: 'Upto 20% Off on Selected Products',
      trim: true,
    },
    promoBadgeLink: {
      type: String,
      default: '',
      trim: true,
    },
    socialLinks: {
      instagram: { type: String, default: '', trim: true },
      facebook: { type: String, default: '', trim: true },
      tiktok: { type: String, default: '', trim: true },
      youtube: { type: String, default: '', trim: true },
    },
    homepageSeo: {
      title: { type: String, default: 'HYPE - Premium Streetwear & Sneakers', trim: true },
      metaDescription: {
        type: String,
        default: 'HYPE - Premium Streetwear & Sneakers. Shop the latest drops, oversized tees, hoodies, and exclusive sneakers.',
        trim: true,
      },
    },
    invoiceConfig: {
      brandSubtitle: { type: String, default: 'STREETWEAR & LUXURY APPAREL', trim: true },
      supplierAddress: { type: String, default: 'Plot No. 42, HYPE Streetwear Studio, Fashion District, Mumbai, Maharashtra - 400001', trim: true },
      supplierPhone: { type: String, default: '+91 99675 89330', trim: true },
      supplierGstin: { type: String, default: '27AABCH1234F1Z5', trim: true },
      defaultHsn: { type: String, default: '61091000', trim: true },
      bankName: { type: String, default: 'HDFC Bank Ltd', trim: true },
      bankAccountName: { type: String, default: 'HYPE STORE PRIVATE LIMITED', trim: true },
      bankAccountNo: { type: String, default: '50200088992211', trim: true },
      bankIfsc: { type: String, default: 'HDFC0000123', trim: true },
      bankBranch: { type: String, default: 'Bandra West, Mumbai', trim: true },
      signatoryName: { type: String, default: 'Authorized Signatory', trim: true },
    },
  },
  {
    timestamps: true,
  }
);

siteSettingsSchema.statics.getSingleton = async function () {
  let doc = await this.findOne({ key: 'global' });
  if (!doc) {
    doc = await this.create({ key: 'global' });
  }
  return doc;
};

module.exports = mongoose.model('SiteSettings', siteSettingsSchema);
