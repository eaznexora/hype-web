const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: false,
    },
    name: {
      type: String,
      default: '',
    },
    title: {
      type: String,
      default: '',
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    mrp: {
      type: Number,
      default: 0,
      min: 0,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    size: {
      type: String,
      default: '',
    },
    color: {
      type: String,
      default: '',
    },
    image: {
      type: String,
      default: '',
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: [true, 'Order number is required'],
      default: () => 'HYPE-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(100 + Math.random() * 900),
      unique: true,
      uppercase: true,
      trim: true,
    },
    invoiceNumber: {
      type: String,
      unique: true,
      sparse: true,
      default: undefined,
      set: (v) => (v === null || v === '' ? undefined : v),
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    customer: {
      name: { type: String, required: true, trim: true },
      email: { type: String, required: true, lowercase: true, trim: true },
      phone: { type: String, default: '', trim: true },
    },
    shippingAddress: {
      fullName: { type: String, default: '' },
      phone: { type: String, default: '' },
      line1: { type: String, default: '' },
      line2: { type: String, default: '' },
      addressLine1: { type: String, default: '' },
      addressLine2: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: '' },
      pincode: { type: String, default: '' },
      country: { type: String, default: 'India' },
    },
    billingAddress: {
      fullName: { type: String, default: '' },
      companyName: { type: String, default: '' },
      gstin: { type: String, default: '' },
      phone: { type: String, default: '' },
      line1: { type: String, default: '' },
      line2: { type: String, default: '' },
      addressLine1: { type: String, default: '' },
      addressLine2: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: '' },
      pincode: { type: String, default: '' },
      country: { type: String, default: 'India' },
    },
    paymentReference: {
      type: String,
      default: null,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: [
        (val) => Array.isArray(val) && val.length > 0,
        'Order must contain at least one item',
      ],
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    discount: {
      type: Number,
      default: 0,
      min: 0,
    },
    couponCode: {
      type: String,
      default: '',
      trim: true,
    },
    shippingFee: {
      type: Number,
      default: 0,
      min: 0,
    },
    deliveryFee: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentMethod: {
      type: String,
      enum: ['UPI', 'Card', 'COD', 'CARD', 'NETBANKING', 'Razorpay', 'razorpay'],
      default: 'UPI',
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed'],
      default: 'pending',
    },
    razorpayOrderId: {
      type: String,
      default: '',
    },
    razorpayPaymentId: {
      type: String,
      default: '',
    },
    razorpaySignature: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: [
        'Pending',
        'Confirmed',
        'Processing',
        'Shipped',
        'Delivered',
        'Cancelled',
        'pending',
        'confirmed',
        'processing',
        'shipped',
        'delivered',
        'cancelled',
      ],
      default: 'Pending',
      index: true,
    },
    orderStatus: {
      type: String,
      enum: [
        'Pending',
        'Confirmed',
        'Processing',
        'Shipped',
        'Delivered',
        'Cancelled',
        'pending',
        'confirmed',
        'processing',
        'shipped',
        'delivered',
        'cancelled',
      ],
      default: 'Pending',
    },
    trackingId: {
      type: String,
      default: '',
      trim: true,
    },
    adminNotes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// Pre-validate normalization: ensure orderNumber and basic requirements exist before Mongoose validation
orderSchema.pre('validate', function (next) {
  if (!this.orderNumber) {
    this.orderNumber = 'HYPE-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(100 + Math.random() * 900);
  }
  // Ensure invoiceNumber is never stored as null (which collides on unique sparse index)
  if (this.invoiceNumber === null || this.invoiceNumber === '') {
    this.invoiceNumber = undefined;
  }
  next();
});

// Pre-save normalization: keep status & orderStatus in sync, normalize titles and addresses
orderSchema.pre('save', function (next) {
  // Ensure invoiceNumber is undefined rather than null
  if (this.invoiceNumber === null || this.invoiceNumber === '') {
    this.invoiceNumber = undefined;
  }
  // Sync status & orderStatus
  const rawStatus = this.status || this.orderStatus || 'Pending';
  const normalized =
    rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1).toLowerCase();
  this.status = normalized;
  this.orderStatus = normalized.toLowerCase();

  // Sync shipping fee & delivery fee
  if (this.shippingFee === undefined && this.deliveryFee !== undefined) {
    this.shippingFee = this.deliveryFee;
  }
  if (this.deliveryFee === undefined && this.shippingFee !== undefined) {
    this.deliveryFee = this.shippingFee;
  }

  // Fallback fullName / phone in shippingAddress from customer
  if (this.customer) {
    if (!this.shippingAddress.fullName && this.customer.name) {
      this.shippingAddress.fullName = this.customer.name;
    }
    if (!this.shippingAddress.phone && this.customer.phone) {
      this.shippingAddress.phone = this.customer.phone;
    }
  }

  // Normalize shippingAddress line1 / addressLine1
  if (this.shippingAddress) {
    if (!this.shippingAddress.line1 && this.shippingAddress.addressLine1) {
      this.shippingAddress.line1 = this.shippingAddress.addressLine1;
    }
    if (!this.shippingAddress.addressLine1 && this.shippingAddress.line1) {
      this.shippingAddress.addressLine1 = this.shippingAddress.line1;
    }
    if (!this.shippingAddress.line2 && this.shippingAddress.addressLine2) {
      this.shippingAddress.line2 = this.shippingAddress.addressLine2;
    }
    if (!this.shippingAddress.addressLine2 && this.shippingAddress.line2) {
      this.shippingAddress.addressLine2 = this.shippingAddress.line2;
    }
  }

  // Fallback billingAddress to shippingAddress if empty
  if (!this.billingAddress || !this.billingAddress.line1 && !this.billingAddress.addressLine1) {
    this.billingAddress = {
      fullName: this.billingAddress?.fullName || this.shippingAddress?.fullName || this.customer?.name || '',
      companyName: this.billingAddress?.companyName || '',
      gstin: this.billingAddress?.gstin || '',
      phone: this.billingAddress?.phone || this.shippingAddress?.phone || this.customer?.phone || '',
      line1: this.shippingAddress?.line1 || this.shippingAddress?.addressLine1 || '',
      line2: this.shippingAddress?.line2 || this.shippingAddress?.addressLine2 || '',
      addressLine1: this.shippingAddress?.addressLine1 || this.shippingAddress?.line1 || '',
      addressLine2: this.shippingAddress?.addressLine2 || this.shippingAddress?.line2 || '',
      city: this.shippingAddress?.city || '',
      state: this.shippingAddress?.state || '',
      pincode: this.shippingAddress?.pincode || '',
      country: this.shippingAddress?.country || 'India',
    };
  } else {
    if (!this.billingAddress.line1 && this.billingAddress.addressLine1) {
      this.billingAddress.line1 = this.billingAddress.addressLine1;
    }
    if (!this.billingAddress.addressLine1 && this.billingAddress.line1) {
      this.billingAddress.addressLine1 = this.billingAddress.line1;
    }
    if (!this.billingAddress.line2 && this.billingAddress.addressLine2) {
      this.billingAddress.line2 = this.billingAddress.addressLine2;
    }
    if (!this.billingAddress.addressLine2 && this.billingAddress.line2) {
      this.billingAddress.addressLine2 = this.billingAddress.line2;
    }
    if (!this.billingAddress.fullName) {
      this.billingAddress.fullName = this.shippingAddress?.fullName || this.customer?.name || '';
    }
    if (!this.billingAddress.phone) {
      this.billingAddress.phone = this.shippingAddress?.phone || this.customer?.phone || '';
    }
  }

  // Ensure each item has both name and title
  if (Array.isArray(this.items)) {
    this.items.forEach((item) => {
      if (!item.title && item.name) item.title = item.name;
      if (!item.name && item.title) item.name = item.title;
    });
  }

  next();
});

// Helpful index on orderStatus and createdAt
orderSchema.index({ orderStatus: 1, createdAt: -1 });

module.exports = mongoose.model('Order', orderSchema);
