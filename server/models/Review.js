const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Product reference is required'],
      index: true,
    },
    productSlug: {
      type: String,
      required: [true, 'Product slug is required'],
      lowercase: true,
      trim: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required'],
      index: true,
    },
    userName: {
      type: String,
      required: [true, 'Reviewer name is required'],
      trim: true,
      maxlength: [100, 'Reviewer name cannot exceed 100 characters'],
    },
    userEmail: {
      type: String,
      default: '',
      lowercase: true,
      trim: true,
    },
    rating: {
      type: Number,
      required: [true, 'Rating is required'],
      min: [1, 'Rating must be between 1 and 5'],
      max: [5, 'Rating must be between 1 and 5'],
      validate: {
        validator: Number.isInteger,
        message: 'Rating must be a whole number between 1 and 5',
      },
    },
    comment: {
      type: String,
      required: [true, 'Review comment is required'],
      trim: true,
      minlength: [2, 'Please write at least a brief comment'],
      maxlength: [2000, 'Review comment cannot exceed 2000 characters'],
    },
    isHidden: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

reviewSchema.index({ productId: 1, isHidden: 1, createdAt: -1 });

/**
 * Recompute live review stats for a product from visible reviews and sync to Product document.
 */
reviewSchema.statics.computeProductStats = async function (productId) {
  const Product = mongoose.model('Product');
  const objId = typeof productId === 'string' ? new mongoose.Types.ObjectId(productId) : productId;

  const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  const rows = await this.aggregate([
    { $match: { productId: objId, isHidden: { $ne: true } } },
    {
      $group: {
        _id: '$rating',
        count: { $sum: 1 },
      },
    },
  ]);

  let totalReviews = 0;
  let weightedSum = 0;
  rows.forEach((r) => {
    const star = Number(r._id);
    const count = Number(r.count) || 0;
    if (star >= 1 && star <= 5) {
      breakdown[star] = count;
      totalReviews += count;
      weightedSum += star * count;
    }
  });

  const averageRating = totalReviews > 0 ? Number((weightedSum / totalReviews).toFixed(1)) : 0;

  try {
    await Product.findByIdAndUpdate(objId, {
      ratingAverage: averageRating,
      ratingCount: totalReviews,
      ratingBreakdown: breakdown,
    });
  } catch (syncErr) {
    console.warn('[REVIEW STATS PRODUCT SYNC WARN]:', syncErr.message);
  }

  return {
    averageRating,
    totalReviews,
    breakdown,
  };
};

module.exports = mongoose.model('Review', reviewSchema);
