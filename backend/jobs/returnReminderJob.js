const Order = require('../models/Order');
const SystemSetting = require('../models/SystemSetting');
const { sendPreReturnReminder } = require('../services/notificationService');
const logger = require('../utils/logger');

async function runReturnReminderJob() {
  if (!Order.db || Order.db.readyState !== 1) return;

  try {

    let leadDays = 2;
    const settings = await SystemSetting.findOne();
    if (settings && settings.notificationLeadTimeDays) {
      leadDays = settings.notificationLeadTimeDays;
    }

    const now = new Date();
    const windowStart = new Date(now.getTime() + leadDays * 24 * 60 * 60 * 1000);
    const windowEnd = new Date(windowStart.getTime() + 60 * 60 * 1000);

    const ordersDueSoon = await Order.find({
      status: { $in: ['WITH_CUSTOMER', 'RESERVED'] },
      endDate: { $gte: windowStart, $lte: windowEnd }
    });

    for (const order of ordersDueSoon) {
      await sendPreReturnReminder(order, leadDays);
    }
  } catch (error) {
    logger.error('Error running return reminder job:', error.message);
  }
}

module.exports = {
  runReturnReminderJob
};
