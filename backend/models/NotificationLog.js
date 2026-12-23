const mongoose = require('mongoose');

const NotificationLogSchema = new mongoose.Schema({
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: true,
    index: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  type: {
    type: String,
    enum: ['RETURN_REMINDER', 'OVERDUE_ALERT', 'PICKUP_READY', 'DEPOSIT_REFUND'],
    required: true,
    index: true
  },
  channel: {
    type: String,
    enum: ['EMAIL'],
    default: 'EMAIL'
  },
  recipient: {
    type: String,
    required: true
  },
  status: {
    type: String,
    enum: ['SENT', 'FAILED'],
    default: 'SENT'
  },
  payload: {
    type: mongoose.Schema.Types.Mixed
  }
}, { timestamps: true });

NotificationLogSchema.index({ orderId: 1, type: 1 }, { unique: true });

module.exports = mongoose.models.NotificationLog || mongoose.model('NotificationLog', NotificationLogSchema);
