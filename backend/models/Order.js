const mongoose = require('mongoose');

const OrderItemSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  productName: { type: String, required: true },
  unitId: { type: String, required: true },
  serialNumber: { type: String, default: '' },
  quantity: { type: Number, default: 1 }
}, { _id: false });

const OrderSchema = new mongoose.Schema({
  orderNumber: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    index: true
  },
  quotationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Quotation'
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  customerDetails: {
    name: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, default: '' }
  },
  items: [OrderItemSchema],
  status: {
    type: String,
    enum: [
      'PENDING_PAYMENT',
      'RESERVED',
      'PICKUP_SCHEDULED',
      'WITH_CUSTOMER',
      'RETURN_DUE',
      'RETURNED',
      'OVERDUE',
      'CANCELLED'
    ],
    default: 'RESERVED',
    index: true
  },
  startDate: {
    type: Date,
    required: true,
    index: true
  },
  endDate: {
    type: Date,
    required: true,
    index: true
  },
  bufferEndDate: {
    type: Date,
    required: true,
    index: true
  },
  actualPickupDate: {
    type: Date
  },
  actualReturnDate: {
    type: Date
  },
  pricing: {
    subtotal: { type: Number, required: true },
    discounts: { type: Number, default: 0 },
    securityDeposit: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true },
    amountPaid: { type: Number, default: 0 },
    balanceDue: { type: Number, default: 0 },
    lateFeeAccrued: { type: Number, default: 0 },
    damageDeduction: { type: Number, default: 0 },
    depositRefunded: { type: Number, default: 0 }
  },
  paymentOption: {
    type: String,
    enum: ['FULL_UPFRONT', 'DEPOSIT_ESCROW'],
    default: 'FULL_UPFRONT'
  },
  contractSignatureDataUrl: {
    type: String
  },
  contractSignedAt: {
    type: Date
  },
  handoverSlipUrl: {
    type: String
  },
  returnInspection: {
    intakeCondition: {
      type: String,
      enum: ['Pristine', 'Minor Wear', 'Damage Flagged', 'Uninspected'],
      default: 'Uninspected'
    },
    notes: { type: String, default: '' },
    preRentalPhoto: { type: String, default: '' },
    postReturnPhoto: { type: String, default: '' },
    technicianName: { type: String, default: '' },
    inspectedAt: { type: Date }
  }
}, { timestamps: true });

module.exports = mongoose.models.Order || mongoose.model('Order', OrderSchema);
