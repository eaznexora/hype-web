const mongoose = require('mongoose');

const inquirySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['contact', 'newsletter'],
      default: 'contact',
      index: true,
    },
    name: {
      type: String,
      default: 'Guest Customer',
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address'],
      index: true,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    subject: {
      type: String,
      trim: true,
      default: 'General Inquiry',
    },
    message: {
      type: String,
      default: 'Subscribed via Footer Stay in the Loop',
      trim: true,
    },
    source: {
      type: String,
      default: 'Contact Inquiry',
      trim: true,
    },
    status: {
      type: String,
      enum: ['unread', 'read', 'in_progress', 'resolved'],
      default: 'unread',
      index: true,
    },
    isRegisteredUser: {
      type: Boolean,
      default: false,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    savedAddress: {
      line1: { type: String, default: '' },
      line2: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: '' },
      pincode: { type: String, default: '' },
    },
    ordersCount: {
      type: Number,
      default: 0,
    },
    totalSpent: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Inquiry', inquirySchema);
