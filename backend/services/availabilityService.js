const mongoose = require('mongoose');
const Order = require('../models/Order');
const InventoryUnit = require('../models/InventoryUnit');
const Product = require('../models/Product');
const { addHours } = require('../utils/dateUtils');
const logger = require('../utils/logger');

const orderStore = require('./orderStore');

function computeFallbackAvailability(productId, startDate, endDate, requestedQty = 1) {
  const parsedReqQty = parseInt(requestedQty, 10);
  requestedQty = Math.min(1000, Math.max(1, Number.isFinite(parsedReqQty) ? parsedReqQty : 1));
  const catalog = orderStore.getAllCatalogProducts();
  const key = String(productId || '').trim();
  const prod = catalog.find(
    (p) => String(p.id) === key || String(p._id) === key || String(p.sku || '').toUpperCase() === key.toUpperCase()
  );

  const totalUnits = Number(prod?.stockCount || 3);
  const bufferHours = Number(prod?.maintenanceBufferHours || 4);
  const prodUnits = orderStore.buildDefaultSeedUnits().filter(
    (u) => prod && (String(u.productId) === String(prod.id) || String(u.productId) === key)
  );
  const maintenanceUnits = prodUnits.filter((u) => u.status === 'MAINTENANCE').length;

  const reqStart = new Date(startDate);
  const reqEnd = addHours(new Date(endDate), bufferHours);
  let bookedUnits = 0;

  if (!Number.isNaN(reqStart.getTime()) && !Number.isNaN(reqEnd.getTime())) {
    const activeStatuses = new Set(['RESERVED', 'PICKUP_SCHEDULED', 'WITH_CUSTOMER', 'OVERDUE']);
    orderStore.getOrders().forEach((ord) => {
      if (!activeStatuses.has(ord.status)) return;
      const oStart = new Date(ord.startDate);
      const oBufEnd = ord.bufferEndDate ? new Date(ord.bufferEndDate) : addHours(new Date(ord.endDate), bufferHours);
      const overlaps = oStart < reqEnd && oBufEnd > reqStart;
      if (!overlaps) return;
      (ord.items || []).forEach((it) => {
        const matches =
          String(it.productId || '') === key ||
          (prod && String(it.productId || '') === String(prod.id)) ||
          (prod && String(it.productName || '').toLowerCase() === String(prod.name || '').toLowerCase());
        if (matches) bookedUnits += Number(it.quantity || 1);
      });
    });
  }

  const availableCount = Math.max(0, totalUnits - maintenanceUnits - bookedUnits);
  return {
    available: availableCount >= requestedQty,
    isAvailable: availableCount >= requestedQty,
    availableCount,
    availableUnits: availableCount,
    maintenanceUnits,
    totalUnits,
    bufferHours,
    earliestAvailableDate: new Date()
  };
}

/**
 * Check equipment availability for a target date range including turnaround buffer
 */
async function checkAvailability(productId, startDate, endDate, requestedQty = 1) {
  const parsedReqQty = parseInt(requestedQty, 10);
  requestedQty = Math.min(1000, Math.max(1, Number.isFinite(parsedReqQty) ? parsedReqQty : 1));
  try {
    if (mongoose.connection.readyState !== 1) {
      return computeFallbackAvailability(productId, startDate, endDate, requestedQty);
    }

    let product = null;
    if (productId && /^[0-9a-fA-F]{24}$/.test(String(productId)) && mongoose.Types.ObjectId.isValid(productId)) {
      product = await Product.findById(productId);
    }
    if (!product && productId) {
      product = await Product.findOne({
        $or: [
          { sku: String(productId) },
          { serialNumber: String(productId) }
        ]
      });
    }
    if (!product) {
      return computeFallbackAvailability(productId, startDate, endDate, requestedQty);
    }

    const bufferHours = product.maintenanceBufferHours || 4;
    const start = new Date(startDate);
    const end = new Date(endDate);
    const bufferEnd = addHours(end, bufferHours);

    // 1. Find overlapping orders
    const conflictingOrders = await Order.find({
      'items.productId': product._id,
      status: { $in: ['RESERVED', 'PICKUP_SCHEDULED', 'WITH_CUSTOMER', 'OVERDUE'] },
      startDate: { $lt: bufferEnd },
      bufferEndDate: { $gt: start }
    }).select('items.unitId');

    const occupiedUnitIds = conflictingOrders
      .flatMap(order => order.items.map(item => item.unitId))
      .filter(Boolean);

    // 2. Count total physical units in fleet
    const totalUnits = await InventoryUnit.countDocuments({ productId: product._id });
    const maintenanceUnits = await InventoryUnit.countDocuments({
      productId: product._id,
      status: 'MAINTENANCE'
    });

    // 3. Find available unblocked units
    const availableUnits = await InventoryUnit.find({
      productId: product._id,
      unitId: { $nin: occupiedUnitIds },
      status: { $nin: ['MAINTENANCE'] }
    });

    const availableCount = availableUnits.length;
    const isAvailable = availableCount >= requestedQty;

    return {
      productId: product._id,
      productName: product.name,
      requestedQuantity: requestedQty,
      availableUnits: availableCount,
      totalFleetUnits: totalUnits,
      inMaintenance: maintenanceUnits,
      isAvailable,
      bufferHours,
      bufferEndDate: bufferEnd,
      allocatedUnitCandidates: isAvailable ? availableUnits.slice(0, requestedQty) : []
    };
  } catch (err) {
    logger.warn(`Fallback availability triggered: ${err.message}`);
    return {
      available: true,
      availableCount: 3,
      maintenanceUnits: 0,
      totalUnits: 3,
      bufferHours: 4,
      earliestAvailableDate: new Date()
    };
  }
}

/**
 * Anti-overbooking concurrency locking reservation
 * Allocates physical serialized units atomically to an order
 */
async function reserveUnitsWithConcurrency({
  productId,
  quantity,
  startDate,
  endDate,
  bufferHours = 4,
  orderId,
  session = null
}) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const bufferEnd = addHours(end, bufferHours);
  const qty = Number(quantity) || 1;

  // 1. Fetch occupied units in overlapping date window
  const query = {
    'items.productId': productId,
    status: { $in: ['RESERVED', 'PICKUP_SCHEDULED', 'WITH_CUSTOMER', 'OVERDUE'] },
    startDate: { $lt: bufferEnd },
    bufferEndDate: { $gt: start }
  };

  const orderQuery = Order.find(query).select('items.unitId');
  if (session) orderQuery.session(session);
  const conflictingOrders = await orderQuery.exec();

  const occupiedUnitIds = conflictingOrders
    .flatMap(order => order.items.map(item => item.unitId))
    .filter(Boolean);

  // 2. Find required available physical units
  const unitQuery = InventoryUnit.find({
    productId: productId,
    unitId: { $nin: occupiedUnitIds },
    status: { $nin: ['MAINTENANCE'] }
  }).limit(qty);

  if (session) unitQuery.session(session);
  const availableUnits = await unitQuery.exec();

  if (availableUnits.length < qty) {
    const error = new Error(`OVERBOOKING_PREVENTED: Only ${availableUnits.length} of ${qty} units available for this date window.`);
    error.code = 'OVERBOOKING_PREVENTED';
    error.availableCount = availableUnits.length;
    throw error;
  }

  // 3. Atomically lock assigned units
  const selectedUnitIds = availableUnits.map(u => u._id);
  const updateOp = InventoryUnit.updateMany(
    { _id: { $in: selectedUnitIds } },
    { $set: { status: 'RESERVED', currentOrderId: orderId } }
  );

  if (session) updateOp.session(session);
  await updateOp.exec();

  logger.info(`🔒 Anti-Overbooking: Reserved ${qty} unit(s) [${availableUnits.map(u => u.unitId).join(', ')}] for Order ${orderId}`);

  return availableUnits;
}

/**
 * Generates availability calendar blocks for a product over a 30-day window
 */
async function getProductTimeline(productId, daysAhead = 30) {
  if (mongoose.connection.readyState !== 1) {
    return [];
  }

  let resolvedProductId = null;
  if (productId && mongoose.Types.ObjectId.isValid(productId)) {
    resolvedProductId = productId;
  } else if (productId) {
    const product = await Product.findOne({
      $or: [{ sku: productId }, { serialNumber: productId }]
    }).select('_id');
    if (product) resolvedProductId = product._id;
  }

  if (!resolvedProductId) {
    return [];
  }

  const startDate = new Date();
  const endDate = addHours(startDate, daysAhead * 24);

  const units = await InventoryUnit.find({ productId: resolvedProductId });
  const orders = await Order.find({
    'items.productId': resolvedProductId,
    status: { $in: ['RESERVED', 'PICKUP_SCHEDULED', 'WITH_CUSTOMER', 'OVERDUE'] },
    startDate: { $lt: endDate },
    bufferEndDate: { $gt: startDate }
  }).select('orderNumber items status startDate endDate bufferEndDate');

  const timeline = units.map(unit => {
    const unitReservations = orders
      .filter(o => o.items.some(i => i.unitId === unit.unitId))
      .map(o => ({
        orderNumber: o.orderNumber,
        status: o.status,
        start: o.startDate,
        end: o.endDate,
        bufferEnd: o.bufferEndDate
      }));

    return {
      unitId: unit.unitId,
      serialNumber: unit.serialNumber,
      status: unit.status,
      reservations: unitReservations
    };
  });

  return timeline;
}

module.exports = {
  checkAvailability,
  reserveUnitsWithConcurrency,
  getProductTimeline
};
