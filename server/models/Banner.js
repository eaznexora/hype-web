const mongoose = require('mongoose');

const bannerSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['homepage-hero', 'fresh-drop', 'promo-banner', 'all-categories-hero'],
      default: 'homepage-hero',
      index: true,
    },
    slotNumber: {
      type: Number,
      required: true,
      min: 1,
      max: 4,
    },
    desktopImage: {
      type: String,
      required: true,
    },
    mobileImage: {
      type: String,
      required: true,
    },
    redirectUrl: {
      type: String,
      default: 'categories.html',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// Compound unique index: type + slotNumber must be unique
bannerSchema.index({ type: 1, slotNumber: 1 }, { unique: true });

module.exports = mongoose.model('Banner', bannerSchema);
