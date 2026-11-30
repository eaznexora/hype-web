const mongoose = require('mongoose');

const cartActivityItemSchema = new mongoose.Schema(
  {
    productId: {
      type: String,
      default: '',
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    image: {
      type: String,
      default: '',
    },
    price: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    mrp: {
      type: Number,
      default: 0,
    },
    size: {
      type: String,
      default: 'M',
    },
    color: {
      type: String,
      default: 'Standard',
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
  },
  { _id: false }
);

const cartActivitySchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    stage: {
      type: String,
      enum: ['cart', 'checkout'],
      default: 'cart',
      index: true,
    },
    status: {
      type: String,
      enum: ['active', 'converted', 'recovered'],
      default: 'active',
      index: true,
    },
    customer: {
      name: { type: String, default: '', trim: true },
      email: { type: String, default: '', lowercase: true, trim: true },
      phone: { type: String, default: '', trim: true },
    },
    shippingAddress: {
      line1: { type: String, default: '', trim: true },
      line2: { type: String, default: '', trim: true },
      city: { type: String, default: '', trim: true },
      state: { type: String, default: '', trim: true },
      pincode: { type: String, default: '', trim: true },
    },
    items: {
      type: [cartActivityItemSchema],
      default: [],
    },
    cartTotal: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastActivityAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Composite indexes for fast query performance
cartActivitySchema.index({ status: 1, lastActivityAt: -1 });
cartActivitySchema.index({ status: 1, stage: 1, lastActivityAt: -1 });

module.exports = mongoose.model('CartActivity', cartActivitySchema);
