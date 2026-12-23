const Order = require('../models/Order');
const InventoryUnit = require('../models/InventoryUnit');
const { calculateLateFee } = require('../utils/dateUtils');
const { sendOverdueAlert } = require('../services/notificationService');
const logger = require('../utils/logger');

async function runOverdueFeeJob() {
  if (!Order.db || Order.db.readyState !== 1) return;

  try {
    const now = new Date();

    const overdueOrders = await Order.find({
      status: { $in: ['WITH_CUSTOMER', 'OVERDUE'] },
      endDate: { $lt: now }
    }).populate('items.productId');

    for (const order of overdueOrders) {
      const primaryItem = order.items?.[0];
      const dailyRate = primaryItem?.productId?.dailyRate || 1000;
      const lateFee = calculateLateFee(order.endDate, now, dailyRate, 15);

      if (lateFee > 0) {
        order.status = 'OVERDUE';
        order.pricing.lateFeeAccrued = lateFee;
        await order.save();

        const unitIds = order.items.map(i => i.unitId);
        await InventoryUnit.updateMany(
          { unitId: { $in: unitIds } },
          { $set: { status: 'OVERDUE' } }
        );

        logger.info(`⚠️ Order ${order.orderNumber} is OVERDUE. Accrued Late Fee: ₹${lateFee}`);
        await sendOverdueAlert(order, lateFee);
      }
    }
  } catch (error) {
    logger.error('Error running overdue fee job:', error.message);
  }
}

module.exports = {
  runOverdueFeeJob
};
