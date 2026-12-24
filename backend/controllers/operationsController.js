const Order = require('../models/Order');
const InventoryUnit = require('../models/InventoryUnit');
const orderStore = require('../services/orderStore');
const { calculateLateFee } = require('../utils/dateUtils');
const { isValidObjectId, isDbReady, safeFindById } = require('../middleware/mongoGuard');
const logger = require('../utils/logger');

function normalizeOperationOrder(rawOrder, now) {
  const o = { ...rawOrder };
  const primaryItem = (o.items && o.items[0]) || {};
  const rawEnd = new Date(o.endDate || now);
  const rawStart = new Date(o.startDate || now);
  const endDt = Number.isNaN(rawEnd.getTime()) ? new Date(now) : rawEnd;
  const startDt = Number.isNaN(rawStart.getTime()) ? new Date(now) : rawStart;
  const isPastReturn = endDt < now;

  let operationalStage = o.operationalStage || o.status || 'RESERVED';
  if (o.status === 'WITH_CUSTOMER') {
    if (isPastReturn) {
      operationalStage = 'OVERDUE';
      const dailyRate = primaryItem?.productId?.dailyRate || 1000;
      if (o.pricing) o.pricing.lateFeeAccrued = calculateLateFee(endDt, now, dailyRate, 15);
    } else {
      const diffHours = (endDt - now) / (1000 * 60 * 60);
      operationalStage = diffHours <= 24 ? 'RETURN_DUE' : 'WITH_CUSTOMER';
    }
  } else if (['RETURNED', 'CLOSED'].includes(o.status)) {
    operationalStage = 'RETURNED';
  }

  const totalAmount = Number(o.pricing?.totalAmount ?? o.totalAmount ?? 0);
  const amountPaid = Number(o.pricing?.amountPaid ?? o.amountPaid ?? 0);
  const balancePending = Number(o.pricing?.balanceDue ?? o.balancePending ?? 0);
  const invoiceStatus = o.invoiceStatus || (
    o.operationalStage === 'PENDING_PAYMENT'
      ? 'AWAITING_PAYMENT'
      : ((o.pricing?.lateFeeAccrued || 0) > 0 ? 'LATE_FEE_ACCRUING' : (balancePending > 0 ? 'PARTIAL_DEPOSIT' : 'PAID_FULL'))
  );

  return {
    ...o,
    id: o.id || o.orderNumber || String(o._id),
    orderNumber: o.orderNumber || o.id,
    operationalStage,
    customerName: o.customerName || o.customerDetails?.name || 'Renter',
    customerEmail: o.customerEmail || o.customerDetails?.email || 'customer@rentflow.io',
    productName: o.productName || primaryItem.productName || 'Equipment Asset',
    unitId: primaryItem.unitId || o.unitId || 'UNIT-FX3-U1',
    startDate: startDt.toISOString(),
    endDate: endDt.toISOString(),
    totalAmount,
    amountPaid,
    balancePending,
    invoiceStatus
  };
}

async function getOperationsHub(req, res, next) {
  try {
    let dbOrders = [];
    if (Order.db && Order.db.readyState === 1) {
      dbOrders = await Order.find().sort({ createdAt: -1 }).populate('items.productId').lean();
    }

    const now = new Date();
    const seen = new Set();
    const mergedRaw = [];
    for (const o of [...orderStore.getOrders(), ...dbOrders]) {
      const key = String(o.orderNumber || o.id || o._id);
      if (!seen.has(key)) {
        seen.add(key);
        mergedRaw.push(o);
      }
    }

    const orders = mergedRaw.map(o => normalizeOperationOrder(o, now));

    const kanban = {
      reserved: [],
      pickupScheduled: [],
      withCustomer: [],
      returnDue: [],
      returned: [],
      overdue: []
    };

    orders.forEach(order => {
      if (order.operationalStage === 'PENDING_PAYMENT' || order.operationalStage === 'RESERVED') kanban.reserved.push(order);
      else if (order.operationalStage === 'PICKUP_SCHEDULED') kanban.pickupScheduled.push(order);
      else if (order.operationalStage === 'WITH_CUSTOMER') kanban.withCustomer.push(order);
      else if (order.operationalStage === 'RETURN_DUE') kanban.returnDue.push(order);
      else if (order.operationalStage === 'OVERDUE') kanban.overdue.push(order);
      else if (order.operationalStage === 'RETURNED') kanban.returned.push(order);
    });

    const maintenanceUnits = orderStore.buildDefaultSeedUnits().filter(u => u.status === 'MAINTENANCE');
    const pendingConfirmation = orders.filter(o => o.operationalStage === 'PENDING_PAYMENT').length;

    res.json({
      success: true,
      orders,
      summary: {
        pickupsToday: kanban.reserved.length + kanban.pickupScheduled.length,
        pendingConfirmation,
        returnsToday: kanban.returnDue.length,
        withCustomer: kanban.withCustomer.length,
        overdueRentals: kanban.overdue.length,
        pendingInspection: kanban.returned.length,
        totalActive: kanban.reserved.length + kanban.pickupScheduled.length + kanban.withCustomer.length + kanban.returnDue.length + kanban.overdue.length,
        overdueCount: kanban.overdue.length
      },
      kanban,
      overdueList: kanban.overdue,
      remindersList: kanban.returnDue,
      maintenanceUnits
    });
  } catch (error) {
    next(error);
  }
}

async function confirmPickup(req, res, next) {
  try {
    const { id } = req.params;
    const memOrder = orderStore.findOrderByIdOrNumber(id);
    if (memOrder) {
      const updated = orderStore.updateOrderStage(id, {
        status: 'WITH_CUSTOMER',
        operationalStage: 'WITH_CUSTOMER',
        actualPickupDate: new Date().toISOString()
      });
      (updated.items || []).forEach(i => orderStore.setUnitStatus(i.unitId, 'WITH_CUSTOMER'));
      return res.json({ success: true, message: 'Equipment picked up and transitioned to WITH_CUSTOMER.', order: updated });
    }

    const order = isDbReady(Order)
      ? (isValidObjectId(id)
          ? await safeFindById(Order, id)
          : await Order.findOne({ orderNumber: String(id).trim().toUpperCase() }))
      : null;

    if (!order) {
      return res.status(404).json({ success: false, error: 'ORDER_NOT_FOUND' });
    }

    order.status = 'WITH_CUSTOMER';
    order.actualPickupDate = new Date();

    if (order.pricing.balanceDue > 0) {
      order.pricing.amountPaid += order.pricing.balanceDue;
      order.pricing.balanceDue = 0;
    }
    await order.save();

    const unitIds = order.items.map(i => i.unitId);
    await InventoryUnit.updateMany(
      { unitId: { $in: unitIds } },
      { $set: { status: 'WITH_CUSTOMER' } }
    );

    logger.info(`🚀 Depot Handover Confirmed for Order: ${order.orderNumber} | Units: ${unitIds.join(', ')}`);

    res.json({
      success: true,
      message: 'Equipment picked up and transitioned to WITH_CUSTOMER.',
      order
    });
  } catch (error) {
    next(error);
  }
}

async function processReturn(req, res, next) {
  try {
    const { id } = req.params;
    const {
      condition = 'Pristine',
      notes = 'All items verified in good order.',
      damageFee,
      damageDeduction,
      technicianName = 'Depot Tech'
    } = req.body || {};
    const effectiveDamageFee = damageFee !== undefined ? damageFee : (damageDeduction !== undefined ? damageDeduction : 0);
    const parsedDamageFee = Number(effectiveDamageFee);
    if (!Number.isFinite(parsedDamageFee) || parsedDamageFee < 0 || parsedDamageFee > 1000000) {
      return res.status(400).json({ error: 'INVALID_DAMAGE_FEE', message: 'damageFee must be a finite non-negative number.' });
    }

    const memOrder = orderStore.findOrderByIdOrNumber(id);
    if (memOrder) {
      const origDep = memOrder.pricing?.securityDeposit || 0;
      const refund = Math.max(0, origDep - parsedDamageFee);
      const updated = orderStore.updateOrderStage(id, {
        status: 'RETURNED',
        operationalStage: 'RETURNED',
        actualReturnDate: new Date().toISOString()
      });
      (updated.items || []).forEach(i => orderStore.setUnitStatus(i.unitId, 'MAINTENANCE'));
      return res.json({
        success: true,
        message: 'Return processed successfully. Units entered maintenance turnaround buffer.',
        order: updated,
        settlement: { originalDeposit: origDep, damageDeduction: parsedDamageFee, lateFeeDeduction: 0, netRefund: refund }
      });
    }

    const order = isDbReady(Order)
      ? (isValidObjectId(id)
          ? await safeFindById(Order, id, 'items.productId')
          : await Order.findOne({ orderNumber: String(id).trim().toUpperCase() }).populate('items.productId'))
      : null;
    if (!order) {
      return res.status(404).json({ success: false, error: 'ORDER_NOT_FOUND' });
    }

    const actualReturnDate = new Date();
    const primaryItem = order.items?.[0];
    const dailyRate = primaryItem?.productId?.dailyRate || 1000;

    const lateFee = calculateLateFee(order.endDate, actualReturnDate, dailyRate, 15);

    const originalDeposit = order.pricing.securityDeposit || 0;
    const totalDeductions = parsedDamageFee + Number(lateFee);
    const depositRefunded = Math.max(0, originalDeposit - totalDeductions);

    order.status = 'RETURNED';
    order.actualReturnDate = actualReturnDate;
    order.pricing.lateFeeAccrued = lateFee;
    order.pricing.damageDeduction = parsedDamageFee;
    order.pricing.depositRefunded = depositRefunded;

    order.returnInspection = {
      intakeCondition: condition,
      notes,
      technicianName,
      inspectedAt: actualReturnDate
    };

    await order.save();

    const unitIds = order.items.map(i => i.unitId);
    await InventoryUnit.updateMany(
      { unitId: { $in: unitIds } },
      {
        $set: {
          status: 'MAINTENANCE',
          conditionGrade: condition === 'Pristine' ? 'MINT' : (condition === 'Minor Wear' ? 'GOOD' : 'DAMAGED'),
          maintenanceStatus: `Turnaround Inspection: ${condition}`
        }
      }
    );

    logger.info(`🔄 Equipment Return Completed for ${order.orderNumber}. Units in MAINTENANCE buffer. Net Refund: ₹${depositRefunded}`);

    res.json({
      success: true,
      message: 'Return processed successfully. Units entered maintenance turnaround buffer.',
      order,
      settlement: {
        originalDeposit,
        damageDeduction: parsedDamageFee,
        lateFeeDeduction: lateFee,
        netRefund: depositRefunded
      }
    });
  } catch (error) {
    next(error);
  }
}

async function completeTurnaround(req, res, next) {
  try {
    const cleanUnitId = String(req.params.unitId || '').trim().toUpperCase().slice(0, 64);
    if (!cleanUnitId) {
      return res.status(400).json({ success: false, error: 'INVALID_UNIT_ID' });
    }
    if (!InventoryUnit.db || InventoryUnit.db.readyState !== 1) {
      orderStore.setUnitStatus(cleanUnitId, 'AVAILABLE');
      return res.json({
        success: true,
        message: `Unit ${cleanUnitId} has been released and is now AVAILABLE.`,
        unit: { unitId: cleanUnitId, status: 'AVAILABLE' }
      });
    }

    const unit = await InventoryUnit.findOne({ unitId: cleanUnitId });
    if (!unit) {
      return res.status(404).json({ success: false, error: 'UNIT_NOT_FOUND' });
    }

    unit.status = 'AVAILABLE';
    unit.maintenanceStatus = 'Certified Clean & Calibrated';
    unit.currentOrderId = null;
    await unit.save();

    logger.info(`✅ Maintenance Turnaround Released: Unit ${unit.unitId} is now AVAILABLE for rent.`);

    res.json({
      success: true,
      message: `Unit ${unit.unitId} has been released and is now AVAILABLE.`,
      unit
    });
  } catch (error) {
    next(error);
  }
}

const path = require('path');
const { SEED_PRODUCTS } = require('../seed/seedData');

function quickDispatchSeedProduct(id) {
  return (SEED_PRODUCTS || []).find((p, idx) => String(p.id || idx + 1) === String(id)) || (SEED_PRODUCTS && SEED_PRODUCTS[0]) || null;
}

async function quickDispatch(req, res, next) {
  try {
    const { customerName, customerPhone, customerEmail, productId, durationDays } = req.body || {};
    const parsedDays = parseInt(durationDays, 10);
    const days = Math.min(365, Math.max(1, Number.isFinite(parsedDays) ? parsedDays : 2));
    const prod = quickDispatchSeedProduct(productId);
    const dailyRate = Number(prod?.dailyRate || 2500);
    const subtotal = dailyRate * days;
    const securityDeposit = Number(prod?.securityDeposit || 3000);
    const totalAmount = subtotal + securityDeposit;
    const now = new Date();
    const endDate = new Date(now.getTime() + days * 86400000);
    const orderNumber = `ORD-QD${Date.now().toString(36).slice(-4).toUpperCase()}`;
    const unitId = prod?.sku ? `${prod.sku.split('-').slice(0, 2).join('-')}-U1` : `UNIT-${productId || 1}-U1`;

    const order = orderStore.recordConfirmedOrder({
      orderNumber,
      quotation: {
        startDate: now.toISOString(),
        endDate: endDate.toISOString(),
        durationDays: days
      },
      paymentOption: 'FULL_UPFRONT',
      gatewayOrderId: `qd_${Date.now().toString(36)}`,
      gatewayPaymentId: `QD-${Date.now().toString(36).toUpperCase()}`,
      customerDetails: {
        name: String(customerName || 'Walk-In Customer').trim().slice(0, 120),
        email: String(customerEmail || 'walkin@rentique.in').trim().toLowerCase().slice(0, 120),
        phone: String(customerPhone || '').trim().slice(0, 30)
      },
      items: [{
        productId: String(productId || '1'),
        productName: prod?.name || 'Equipment Asset',
        unitId,
        serialNumber: `SN-${unitId}`,
        quantity: 1
      }],
      pricing: {
        subtotal,
        discounts: 0,
        securityDeposit,
        totalAmount,
        amountPaid: totalAmount,
        balanceDue: 0
      }
    });

    orderStore.updateOrderStage(orderNumber, {
      status: 'WITH_CUSTOMER',
      operationalStage: 'WITH_CUSTOMER',
      pickedUpAt: now.toISOString()
    });
    orderStore.setUnitStatus(unitId, 'WITH_CUSTOMER');

    logger.info(`⚡ Quick Dispatch Created: ${orderNumber} | ${order.productName} -> ${order.customerName}`);
    return res.status(201).json({
      success: true,
      message: `Quick dispatch order ${orderNumber} active.`,
      order
    });
  } catch (error) {
    next(error);
  }
}

async function confirmPendingHold(req, res, next) {
  try {
    const { id } = req.params;
    const updated = orderStore.updateOrderStage(id, {
      status: 'RESERVED',
      operationalStage: 'RESERVED'
    });
    if (updated) {
      return res.json({ success: true, message: `Deal ${updated.orderNumber} confirmed and reserved.`, order: updated });
    }
    if (isDbReady(Order)) {
      const order = isValidObjectId(id)
        ? await safeFindById(Order, id)
        : await Order.findOne({ orderNumber: String(id).trim().toUpperCase() });
      if (order) {
        order.status = 'RESERVED';
        await order.save();
        return res.json({ success: true, message: `Deal ${order.orderNumber} confirmed and reserved.`, order });
      }
    }
    return res.status(404).json({ success: false, error: 'ORDER_NOT_FOUND' });
  } catch (error) {
    next(error);
  }
}

async function cancelOrderHold(req, res, next) {
  try {
    const { id } = req.params;
    const released = orderStore.releaseHold(id);
    if (released) {
      return res.json({ success: true, message: `Hold ${released.orderNumber} released; stock restored.`, order: released });
    }
    if (isDbReady(Order)) {
      const order = isValidObjectId(id)
        ? await safeFindById(Order, id)
        : await Order.findOne({ orderNumber: String(id).trim().toUpperCase() });
      if (order) {
        order.status = 'CANCELLED';
        await order.save();
        const unitIds = (order.items || []).map(i => i.unitId).filter(Boolean);
        if (unitIds.length > 0) {
          await InventoryUnit.updateMany({ unitId: { $in: unitIds } }, { $set: { status: 'AVAILABLE' } });
        }
        return res.json({ success: true, message: `Hold ${order.orderNumber} released; stock restored.`, order });
      }
    }
    return res.status(404).json({ success: false, error: 'ORDER_NOT_FOUND' });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getOperationsHub,
  confirmPickup,
  confirmPendingHold,
  cancelOrderHold,
  processReturn,
  completeTurnaround,
  quickDispatch
};
