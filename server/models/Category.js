const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
    },
    slug: {
      type: String,
      required: [true, 'Category slug is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    parent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      default: null,
    },
    level: {
      type: Number,
      enum: [1, 2, 3],
      default: 1,
    },
    ancestors: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Category',
      },
    ],
    displayOrder: {
      type: Number,
      default: 0,
    },
    showInDesktopNav: {
      type: Boolean,
      default: false,
    },
    desktopNavOrder: {
      type: Number,
      default: 99,
    },
    showInAllCategories: {
      type: Boolean,
      default: true,
    },
    allCategoriesOrder: {
      type: Number,
      default: 999,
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

categorySchema.pre('validate', function (next) {
  if (!this.parent) {
    this.parent = null;
    this.level = 1;
    this.ancestors = [];
  }
  next();
});

// Indexes for hierarchy traversal, sibling uniqueness, desktop nav, and storefront lookups
categorySchema.index({ parent: 1, name: 1 }, { unique: true });
categorySchema.index({ parent: 1, displayOrder: 1 });
categorySchema.index({ level: 1, isActive: 1 });
categorySchema.index({ ancestors: 1 });
categorySchema.index({ showInDesktopNav: 1, desktopNavOrder: 1 });
categorySchema.index({ showInAllCategories: 1, allCategoriesOrder: 1 });
categorySchema.index({ isActive: 1 });

let _legacyNameIndexChecked = false;
categorySchema.statics.ensureHierarchyIndexes = async function ensureHierarchyIndexes() {
  if (_legacyNameIndexChecked) return;
  _legacyNameIndexChecked = true;
  try {
    const indexes = await this.collection.indexes();
    const legacyNameIdx = indexes.find(
      (idx) => idx.name === 'name_1' && idx.unique
    );
    if (legacyNameIdx) {
      await this.collection.dropIndex('name_1');
    }
  } catch (err) {
    // Allow lazy retry only if connection wasn't ready
    if (err && /topology|connect/i.test(err.message || '')) {
      _legacyNameIndexChecked = false;
    }
  }
};

module.exports = mongoose.model('Category', categorySchema);

