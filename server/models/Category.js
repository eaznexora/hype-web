const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Category name is required'],
      unique: true,
      trim: true,
    },
    slug: {
      type: String,
      required: [true, 'Category slug is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    showInDesktopNav: {
      type: Boolean,
      default: false,
    },
    desktopNavOrder: {
      type: Number,
      default: 99,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    heroDesktopImage: {
      type: String,
      default: '',
    },
    heroMobileImage: {
      type: String,
      default: '',
    },
    cardImage: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

// Index for high-performance desktop nav and storefront lookups
categorySchema.index({ showInDesktopNav: 1, desktopNavOrder: 1 });
categorySchema.index({ isActive: 1 });

module.exports = mongoose.model('Category', categorySchema);

