const mongoose = require('mongoose');

const homepageSectionSchema = new mongoose.Schema(
  {
    slotNumber: {
      type: Number,
      required: [true, 'Slot number is required'],
      unique: true,
      min: [1, 'Slot number must be at least 1'],
      index: true,
    },
    isCustom: {
      type: Boolean,
      default: false,
    },
    title: {
      type: String,
      required: [true, 'Section title is required'],
      trim: true,
      default: 'You might also like!',
    },
    filterType: {
      type: String,
      enum: ['latest', 'trending', 'category', 'manual'],
      default: 'latest',
    },
    categorySlug: {
      type: String,
      trim: true,
      default: '',
    },
    productIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
      },
    ],
    maxItems: {
      type: Number,
      default: 6,
      min: [1, 'Maximum items must be at least 1'],
      max: [12, 'Maximum items cannot exceed 12'],
    },
    viewAllUrl: {
      type: String,
      trim: true,
      default: 'categories.html',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent model recompilation in serverless / hot reload environments
const HomepageSection =
  mongoose.models.HomepageSection || mongoose.model('HomepageSection', homepageSectionSchema);

module.exports = HomepageSection;
