const cron = require('node-cron');
const { runReturnReminderJob } = require('./returnReminderJob');
const { runOverdueFeeJob } = require('./overdueFeeJob');
const { runBufferReleaseJob } = require('./bufferReleaseJob');
const logger = require('../utils/logger');

function initSchedulers() {
  logger.info('⏰ Initializing RentFlow Background Task Schedulers...');

  cron.schedule('*/30 * * * *', async () => {
    logger.debug('[Cron] Running Pre-Return Reminder Job...');
    await runReturnReminderJob();
  });

  const overdueCronExpr = process.env.NODE_ENV === 'development' ? '*/15 * * * *' : '0 * * * *';
  cron.schedule(overdueCronExpr, async () => {
    logger.debug('[Cron] Running Overdue Fee Calculation Job...');
    await runOverdueFeeJob();
  });

  cron.schedule('*/15 * * * *', async () => {
    logger.debug('[Cron] Running Turnaround Buffer Auto-Release Job...');
    await runBufferReleaseJob();
  });

  logger.info('✅ Schedulers active: Pre-return reminders (30m), Overdue penalties (1h), Buffer unlock (15m).');
}

module.exports = {
  initSchedulers
};
