const mongoose = require('mongoose');

const cardSchema = new mongoose.Schema(
  {
    slot: {
      type: Number,
      required: true,
      min: 1,
      max: 4,
    },
    image: {
      type: String,
      required: true,
    },
    redirectUrl: {
      type: String,
      default: 'categories.html',
    },
  },
  { _id: false }
);

const attentionBannerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Banner section name is required'],
      trim: true,
    },
    titleImage: {
      type: String,
      required: [true, 'Title text image is required'],
    },
    desktopBgImage: {
      type: String,
      required: [true, 'Desktop background image is required'],
    },
    mobileBgImage: {
      type: String,
      required: [true, 'Mobile background image is required'],
    },
    cards: {
      type: [cardSchema],
      validate: {
        validator: function (val) {
          return Array.isArray(val) && val.length === 4;
        },
        message: 'Attention banners must contain exactly 4 cards.',
      },
      required: true,
    },
    displayOrder: {
      type: Number,
      default: 1,
      min: 1,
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

attentionBannerSchema.index({ displayOrder: 1, isActive: 1 });

module.exports = mongoose.model('AttentionBanner', attentionBannerSchema);
