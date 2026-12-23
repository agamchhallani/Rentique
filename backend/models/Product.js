const mongoose = require('mongoose');

const AccessorySchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, required: true },
  category: { type: String, default: 'General' },
  dailyPrice: { type: Number, required: true },
  icon: { type: String, default: '📦' },
  imageUrl: { type: String }
}, { _id: false });

const SpecificationSchema = new mongoose.Schema({
  label: { type: String, required: true },
  value: { type: String, required: true }
}, { _id: false });

const ProductSchema = new mongoose.Schema({
  sku: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    uppercase: true,
    index: true
  },
  name: {
    type: String,
    required: true,
    trim: true,
    index: 'text'
  },
  category: {
    type: String,
    required: true,
    index: true
  },
  description: {
    type: String,
    default: ''
  },
  imageUrl: {
    type: String,
    required: true
  },
  gallery: [{
    type: String
  }],
  isRentable: {
    type: Boolean,
    default: true,
    index: true
  },
  stockCount: {
    type: Number,
    required: true,
    min: 0,
    default: 1
  },

  hourlyRate: {
    type: Number,
    required: true,
    min: 0
  },
  dailyRate: {
    type: Number,
    required: true,
    min: 0
  },
  weeklyRate: {
    type: Number,
    required: true,
    min: 0
  },
  monthlyRate: {
    type: Number,
    required: true,
    min: 0
  },
  securityDeposit: {
    type: Number,
    default: 0,
    min: 0
  },
  maintenanceBufferHours: {
    type: Number,
    default: 4,
    min: 0
  },
  lateFeeDailyPercent: {
    type: Number,
    default: 15,
    min: 0
  },
  specifications: [SpecificationSchema],
  accessories: [AccessorySchema],
  tags: [{
    type: String,
    index: true
  }]
}, { timestamps: true });

module.exports = mongoose.models.Product || mongoose.model('Product', ProductSchema);
