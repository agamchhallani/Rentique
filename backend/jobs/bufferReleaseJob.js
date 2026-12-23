const InventoryUnit = require('../models/InventoryUnit');
const Order = require('../models/Order');
const logger = require('../utils/logger');

async function runBufferReleaseJob() {
  if (!InventoryUnit.db || InventoryUnit.db.readyState !== 1) return;

  try {
    const now = new Date();

    const maintenanceUnits = await InventoryUnit.find({ status: 'MAINTENANCE' }).populate('currentOrderId');

    for (const unit of maintenanceUnits) {
      let shouldRelease = false;

      if (unit.currentOrderId && unit.currentOrderId.bufferEndDate) {
        if (now >= new Date(unit.currentOrderId.bufferEndDate)) {
          shouldRelease = true;
        }
      } else {

        const updatedTime = new Date(unit.updatedAt).getTime();
        if (now.getTime() - updatedTime >= 4 * 60 * 60 * 1000) {
          shouldRelease = true;
        }
      }

      if (shouldRelease) {
        unit.status = 'AVAILABLE';
        unit.maintenanceStatus = 'Certified Clean & Operable';
        unit.currentOrderId = null;
        await unit.save();
        logger.info(`✨ Auto-Released Unit ${unit.unitId} from Turnaround Buffer to AVAILABLE.`);
      }
    }
  } catch (error) {
    logger.error('Error running buffer release job:', error.message);
  }
}

module.exports = {
  runBufferReleaseJob
};
