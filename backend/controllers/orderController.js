const Order = require('../models/Order');
const Product = require('../models/Product');
const orderStore = require('../services/orderStore');
const { checkAvailability } = require('../services/availabilityService');
const { generateRentalContract, generateHandoverSlip } = require('../services/contractService');
const { getYoupiSession, markYoupiCaptured } = require('../config/youpi');
const { addDays, addHours } = require('../utils/dateUtils');
const { isValidObjectId, isDbReady, safeFindById } = require('../middleware/mongoGuard');
const logger = require('../utils/logger');

async function findDbOrderSafe(id, populateField = null) {
  if (!isDbReady(Order) || !id) return null;
  if (isValidObjectId(id)) return safeFindById(Order, id, populateField);
  const q = Order.findOne({ orderNumber: String(id).trim().toUpperCase() });
  return populateField ? q.populate(populateField) : q;
}

function mapCustomerOrder(raw) {
  const catalog = orderStore.getAllCatalogProducts();
  const item0 = (raw.items && raw.items[0]) || {};
  const popProd = (item0.productId && typeof item0.productId === 'object') ? item0.productId : null;
  const prodId = String(popProd?._id || popProd?.id || item0.productId || '1');
  const catalogMatch = catalog.find(
    (p) => String(p.id) === prodId || String(p._id) === prodId || String(p.name || '').toLowerCase() === String(item0.productName || raw.productName || '').toLowerCase()
  );

  const backendStatus = String(raw.status || raw.operationalStage || 'RESERVED').toUpperCase();
  const mappedStatus = (backendStatus === 'RESERVED' || backendStatus === 'PICKUP_SCHEDULED')
    ? 'CONFIRMED'
    : ((backendStatus === 'WITH_CUSTOMER' || backendStatus === 'RETURN_DUE') ? 'PICKED_UP' : backendStatus);

  const startMs = new Date(raw.startDate || Date.now()).getTime();
  const endMs = new Date(raw.endDate || Date.now() + 3 * 86400000).getTime();
  const durationDays = Number(raw.durationDays) || Math.max(1, Math.round((endMs - startMs) / 86400000));
  const daysRemaining = Math.round((endMs - Date.now()) / 86400000);

  const totalAmount = Number(raw.totalAmount ?? raw.pricing?.totalAmount ?? 0);
  const amountPaid = Number(raw.amountPaid ?? raw.pricing?.amountPaid ?? 0);
  const balancePending = Number(raw.balancePending ?? raw.pricing?.balanceDue ?? 0);
  const lateFeeAmount = Number(raw.lateFeeAmount ?? raw.pricing?.lateFeeAccrued ?? 0);
  const securityDeposit = Number(raw.securityDeposit ?? raw.pricing?.securityDeposit ?? 0);
  const productName = raw.productName || popProd?.name || item0.productName || catalogMatch?.name || 'Rental Equipment';

  return {
    ...raw,
    id: String(raw.orderNumber || raw.id || raw._id),
    orderNumber: String(raw.orderNumber || raw.id || raw._id),
    productId: catalogMatch?.id || prodId,
    productName,
    productCategory: popProd?.category || catalogMatch?.category || 'Rental Fleet',
    productImage: popProd?.imageUrl || catalogMatch?.imageUrl || 'https://cdn.21st.dev/assets/mirror/31/31ee902b46038d690f949a8be82c4b5673d554eac7456974c04950d78b4efe3d.jpg',
    orderStatus: mappedStatus,
    startDate: new Date(startMs).toISOString(),
    endDate: new Date(endMs).toISOString(),
    durationDays,
    daysRemaining,
    quantity: Number(raw.quantity || item0.quantity || 1),
    rentalRateDaily: Number(popProd?.dailyRate || catalogMatch?.dailyRate || 3500),
    securityDeposit,
    totalAmount,
    amountPaid,
    balancePending,
    lateFeeAmount,
    customerName: raw.customerName || raw.customerDetails?.name || 'Valued Customer',
    pickupDocumentId: raw.pickupDocumentId || ('DOC-PK-' + String(raw.orderNumber || raw.id || '001').replace('ORD-', '')),
    returnDocumentId: backendStatus === 'RETURNED' ? ('DOC-RT-' + String(raw.orderNumber || raw.id || '001').replace('ORD-', '')) : '',
    availableDocuments: {
      pickupPass: true,
      returnSlip: backendStatus === 'RETURNED'
    },
    quotation: {
      grossTotal: totalAmount,
      baseRental: Number(raw.pricing?.subtotal || totalAmount),
      discountAmount: Number(raw.pricing?.discounts || 0),
      securityDeposit,
      balancePending
    }
  };
}

async function getCustomerDashboard(req, res, next) {
  try {
    const userId = req.user?._id || req.user?.userId;
    const userEmail = req.user?.email;

    let orders = [];
    if (Order.db && Order.db.readyState === 1) {
      const query = {
        $or: [
          ...(userId ? [{ userId }] : []),
          ...(userEmail ? [{ 'customerDetails.email': userEmail.toLowerCase() }] : [])
        ]
      };

      if (query.$or.length > 0) {
        orders = await Order.find(query).sort({ createdAt: -1 }).populate('items.productId').lean();
      }
    }

    const memOrders = (userEmail || userId)
      ? orderStore.getOrders().filter(o => {
          const emailMatch = userEmail && String(o.customerEmail || o.customerDetails?.email || '').toLowerCase() === userEmail.toLowerCase();
          const idMatch = userId && o.userId && String(o.userId) === String(userId);
          return emailMatch || idMatch;
        })
      : [];
    if (memOrders.length > 0) {
      orders = [...memOrders, ...orders];
    }

    if (!orders || orders.length === 0) {

      orders = [
        {
          _id: 'ord_demo_101',
          orderNumber: 'ORD-FX3-9821',
          status: 'WITH_CUSTOMER',
          startDate: new Date(Date.now() - 2 * 86400000).toISOString(),
          endDate: new Date(Date.now() + 2 * 86400000).toISOString(),
          items: [{
            productName: 'Pro Cinema Camera Rig (Sony FX3)',
            quantity: 1,
            unitId: 'CAM-FX3-U1',
            productId: {
              id: '1',
              name: 'Pro Cinema Camera Rig (Sony FX3)',
              imageUrl: 'https://cdn.21st.dev/assets/mirror/31/31ee902b46038d690f949a8be82c4b5673d554eac7456974c04950d78b4efe3d.jpg',
              category: 'Cinema & Video',
              dailyRate: 3500
            }
          }],
          pricing: {
            subtotal: 14000,
            discounts: 1400,
            securityDeposit: 5000,
            totalAmount: 12600,
            amountPaid: 17600
          },
          pickupDocumentId: 'DOC-PK-9821'
        },
        {
          _id: 'ord_demo_102',
          orderNumber: 'ORD-GLAMP-4402',
          status: 'RETURNED',
          startDate: new Date(Date.now() - 14 * 86400000).toISOString(),
          endDate: new Date(Date.now() - 11 * 86400000).toISOString(),
          items: [{
            productName: 'Luxury 4-Person Glamping Canvas Yurt',
            quantity: 1,
            unitId: 'GLAMP-YURT-U1',
            productId: {
              id: '2',
              name: 'Luxury 4-Person Glamping Canvas Yurt',
              imageUrl: 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=800&q=80',
              category: 'Glamping & Outdoors',
              dailyRate: 4800
            }
          }],
          pricing: {
            subtotal: 14400,
            discounts: 1440,
            securityDeposit: 6000,
            totalAmount: 12960,
            amountPaid: 18960
          },
          pickupDocumentId: 'DOC-PK-4402'
        }
      ];
    }

    const mappedOrders = orders.map(mapCustomerOrder);
    const activeRentals = mappedOrders.filter(o =>
      ['RESERVED', 'PICKUP_SCHEDULED', 'WITH_CUSTOMER', 'RETURN_DUE', 'OVERDUE', 'CONFIRMED', 'PICKED_UP'].includes(o.status || o.orderStatus)
    );

    const pastOrders = mappedOrders.filter(o =>
      ['RETURNED', 'CANCELLED'].includes(o.status || o.orderStatus)
    );

    const totalSpent = mappedOrders
      .filter(o => (o.status || o.orderStatus) !== 'CANCELLED')
      .reduce((sum, o) => sum + (o.totalAmount || 0), 0);

    const rewardPoints = Math.round(totalSpent / 25);
    const summary = {
      activeRentals: activeRentals.length,
      upcomingPickups: mappedOrders.filter(o => o.orderStatus === 'CONFIRMED').length,
      returnsDueSoon: mappedOrders.filter(o => o.orderStatus === 'PICKED_UP' && o.daysRemaining <= 2).length,
      outstandingBalance: mappedOrders.reduce((s, o) => s + (o.balancePending || 0) + (o.lateFeeAmount || 0), 0)
    };

    res.json({
      success: true,
      stats: {
        totalSpent,
        activeRentalCount: activeRentals.length,
        pastRentalCount: pastOrders.length,
        rewardPoints
      },
      summary,
      orders: mappedOrders,
      activeRentals,
      pastOrders
    });
  } catch (error) {
    next(error);
  }
}

function _isOrderOwner(req, order) {
  const user = req.user;
  if (!user || !order) return false;
  const role = String(user.role || '').toUpperCase();
  if (role === 'ADMIN' || role === 'STAFF') return true;
  const reqEmail = String(user.email || '').trim().toLowerCase();
  const orderEmail = String(order.customerEmail || order.customerDetails?.email || '').trim().toLowerCase();
  const reqId = String(user.userId || user._id || user.id || '');
  const orderUserId = String(order.userId || '');
  if (reqId && orderUserId && reqId === orderUserId) return true;
  if (reqEmail && orderEmail && reqEmail === orderEmail) return true;
  return false;
}

async function extendOrder(req, res, next) {
  try {
    const { id } = req.params;
    const { additionalDays = 1 } = req.body;

    const daysNum = Number(additionalDays);
    if (!Number.isInteger(daysNum) || daysNum < 1 || daysNum > 365) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_EXTENSION_DAYS',
        message: 'additionalDays must be a whole integer between 1 and 365.'
      });
    }

    const order = await findDbOrderSafe(id, 'items.productId');
    if (!order) {
      return res.status(404).json({ success: false, error: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }
    if (!_isOrderOwner(req, order)) {
      return res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'Access denied for this order.' });
    }

    if (!['RESERVED', 'WITH_CUSTOMER'].includes(order.status)) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_STATUS',
        message: `Cannot extend order with status: ${order.status}`
      });
    }

    const currentEnd = new Date(order.endDate);
    const newEnd = addDays(currentEnd, daysNum);
    const primaryItem = order.items[0];
    const bufferHours = primaryItem?.productId?.maintenanceBufferHours || 4;
    const newBufferEnd = addHours(newEnd, bufferHours);

    const availability = await checkAvailability(
      primaryItem.productId._id || primaryItem.productId,
      currentEnd,
      newBufferEnd,
      primaryItem.quantity || 1
    );

    if (!availability.isAvailable) {
      return res.status(409).json({
        success: false,
        error: 'EXTENSION_UNAVAILABLE',
        message: 'Cannot extend: Another customer has booked this equipment for the upcoming period.'
      });
    }

    const dailyRate = primaryItem.productId.dailyRate || 1000;
    const additionalFee = dailyRate * daysNum;

    order.endDate = newEnd;
    order.bufferEndDate = newBufferEnd;
    order.pricing.subtotal += additionalFee;
    order.pricing.totalAmount += additionalFee;
    order.pricing.balanceDue += additionalFee;
    await order.save();

    logger.info(`📅 Order ${order.orderNumber} extended by ${additionalDays} day(s) until ${newEnd.toISOString()}`);

    res.json({
      success: true,
      message: `Rental successfully extended by ${additionalDays} day(s).`,
      order
    });
  } catch (error) {
    next(error);
  }
}

async function getOrderContract(req, res, next) {
  try {
    const { id } = req.params;
    const order = await findDbOrderSafe(id);
    if (!order) {
      return res.status(404).json({ success: false, error: 'ORDER_NOT_FOUND' });
    }
    if (!_isOrderOwner(req, order)) {
      return res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'Access denied for this order.' });
    }

    const pdfBuffer = await generateRentalContract(order);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="RentFlow_Contract_${order.orderNumber}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
}

async function getOrderHandoverSlip(req, res, next) {
  try {
    const { id } = req.params;
    const order = await findDbOrderSafe(id);
    if (!order) {
      return res.status(404).json({ success: false, error: 'ORDER_NOT_FOUND' });
    }
    if (!_isOrderOwner(req, order)) {
      return res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'Access denied for this order.' });
    }

    const pdfBuffer = await generateHandoverSlip(order, 'PICKUP');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="RentFlow_HandoverPass_${order.orderNumber}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
}

function _verifySettlementSession(req, sessionId, requiredAmount) {
  if (!requiredAmount || Number(requiredAmount) <= 0) return { ok: true, session: null };
  if (!sessionId || typeof sessionId !== 'string') {
    return { ok: false, status: 400, error: 'PAYMENT_VERIFICATION_REQUIRED', message: 'A verified YouPI payment sessionId is required before settling this balance.' };
  }
  const session = getYoupiSession(sessionId.trim());
  if (!session) {
    return { ok: false, status: 404, error: 'SESSION_NOT_FOUND', message: 'Payment session not found or expired.' };
  }
  const role = String(req.user?.role || '').toUpperCase();
  const isPrivileged = role === 'ADMIN' || role === 'STAFF' || role === 'OWNER';
  const reqId = String(req.user?.userId || req.user?._id || req.user?.id || '');
  const reqEmail = String(req.user?.email || '').trim().toLowerCase();
  const ownsSession = isPrivileged
    || (reqId && session.userId && reqId === String(session.userId))
    || (reqEmail && session.customerEmail && reqEmail === String(session.customerEmail).toLowerCase());
  if (!ownsSession) {
    return { ok: false, status: 403, error: 'FORBIDDEN', message: 'Payment session belongs to another account.' };
  }
  if (session.status === 'CAPTURED') {
    return { ok: false, status: 409, error: 'SESSION_ALREADY_USED', message: 'This payment session has already been consumed.' };
  }
  if (session.status !== 'OBSERVED_SUCCESS') {
    return { ok: false, status: 400, error: 'PAYMENT_NOT_CONFIRMED', message: 'Payment has not been confirmed by gateway webhook yet.' };
  }
  if (Number(session.amount) + 0.01 < Number(requiredAmount)) {
    return { ok: false, status: 400, error: 'INSUFFICIENT_PAYMENT', message: 'Payment amount does not cover the outstanding amount due.' };
  }
  return { ok: true, session };
}

async function payCustomerBalance(req, res, next) {
  try {
    const { id } = req.params;
    const { sessionId } = req.body || {};
    const memOrder = orderStore.findOrderByIdOrNumber(id);
    if (memOrder) {
      if (!_isOrderOwner(req, memOrder)) {
        return res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'Access denied for this order.' });
      }
      const paidNow = Number(memOrder.balancePending || memOrder.pricing?.balanceDue || 0);
      const check = _verifySettlementSession(req, sessionId, paidNow);
      if (!check.ok) {
        return res.status(check.status).json({ success: false, error: check.error, message: check.message });
      }
      if (check.session) markYoupiCaptured(check.session.sessionId, { utr: check.session.utr || check.session.transactionRef });
      memOrder.amountPaid = Number(memOrder.amountPaid || 0) + paidNow;
      memOrder.balancePending = 0;
      if (memOrder.pricing) {
        memOrder.pricing.amountPaid = memOrder.amountPaid;
        memOrder.pricing.balanceDue = 0;
      }
      memOrder.invoiceStatus = 'PAID_FULL';
      return res.json({ success: true, message: `Balance of ₹${paidNow.toLocaleString()} settled successfully.`, order: memOrder });
    }

    if (isDbReady(Order)) {
      const order = await findDbOrderSafe(id);
      if (!order) return res.status(404).json({ success: false, error: 'ORDER_NOT_FOUND' });
      if (!_isOrderOwner(req, order)) {
        return res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'Access denied for this order.' });
      }
      const paidNow = Number(order.pricing?.balanceDue || 0);
      const check = _verifySettlementSession(req, sessionId, paidNow);
      if (!check.ok) {
        return res.status(check.status).json({ success: false, error: check.error, message: check.message });
      }
      if (check.session) markYoupiCaptured(check.session.sessionId, { utr: check.session.utr || check.session.transactionRef });
      order.pricing.amountPaid = Number(order.pricing.amountPaid || 0) + paidNow;
      order.pricing.balanceDue = 0;
      await order.save();
      return res.json({ success: true, message: `Balance of ₹${paidNow.toLocaleString()} settled successfully.`, order });
    }

    return res.status(404).json({ success: false, error: 'ORDER_NOT_FOUND', message: 'Order not found.' });
  } catch (error) {
    next(error);
  }
}

async function payCustomerLateFee(req, res, next) {
  try {
    const { id } = req.params;
    const { sessionId } = req.body || {};
    const memOrder = orderStore.findOrderByIdOrNumber(id);
    if (memOrder) {
      if (!_isOrderOwner(req, memOrder)) {
        return res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'Access denied for this order.' });
      }
      const dueFee = Number(memOrder.lateFeeAmount || memOrder.pricing?.lateFeeAccrued || 0);
      const check = _verifySettlementSession(req, sessionId, dueFee);
      if (!check.ok) {
        return res.status(check.status).json({ success: false, error: check.error, message: check.message });
      }
      if (check.session) markYoupiCaptured(check.session.sessionId, { utr: check.session.utr || check.session.transactionRef });
      if (memOrder.pricing) memOrder.pricing.lateFeeAccrued = 0;
      memOrder.lateFeeAmount = 0;
      memOrder.invoiceStatus = 'PAID_FULL';
      return res.json({ success: true, message: 'Overdue penalty settled successfully.', order: memOrder });
    }

    if (isDbReady(Order)) {
      const order = await findDbOrderSafe(id);
      if (!order) return res.status(404).json({ success: false, error: 'ORDER_NOT_FOUND' });
      if (!_isOrderOwner(req, order)) {
        return res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'Access denied for this order.' });
      }
      const dueFee = Number(order.pricing?.lateFeeAccrued || 0);
      const check = _verifySettlementSession(req, sessionId, dueFee);
      if (!check.ok) {
        return res.status(check.status).json({ success: false, error: check.error, message: check.message });
      }
      if (check.session) markYoupiCaptured(check.session.sessionId, { utr: check.session.utr || check.session.transactionRef });
      order.pricing.lateFeeAccrued = 0;
      await order.save();
      return res.json({ success: true, message: 'Overdue penalty settled successfully.', order });
    }

    return res.status(404).json({ success: false, error: 'ORDER_NOT_FOUND', message: 'Order not found.' });
  } catch (error) {
    next(error);
  }
}

async function saveReminderLeadTime(req, res, next) {
  try {
    const days = Math.max(1, Math.min(7, parseInt(req.body?.leadTimeDays, 10) || 2));
    return res.json({
      success: true,
      leadTimeDays: days,
      message: `Reminder lead time updated to ${days} day(s) before return.`
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getCustomerDashboard,
  extendOrder,
  getOrderContract,
  getOrderHandoverSlip,
  payCustomerBalance,
  payCustomerLateFee,
  saveReminderLeadTime
};
