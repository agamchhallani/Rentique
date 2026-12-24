const crypto = require('crypto');
const mongoose = require('mongoose');
const {
  createYoupiSession,
  getYoupiSession,
  markYoupiObserved,
  markYoupiCaptured,
  verifyYoupiSignature,
  isExternalServerConfigured,
  getYoupiConfig
} = require('../config/youpi');
const Quotation = require('../models/Quotation');
const Order = require('../models/Order');
const Payment = require('../models/Payment');
const User = require('../models/User');
const Product = require('../models/Product');
const { reserveUnitsWithConcurrency } = require('../services/availabilityService');
const { sendOrderConfirmation } = require('../services/notificationService');
const { recordConfirmedOrder, recordPendingHold } = require('../services/orderStore');
const { addHours } = require('../utils/dateUtils');
const logger = require('../utils/logger');

function toValidNumber(value) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

async function resolveQuotationAndAmount(req, quotationId, paymentOption, forcedDemoFlag = null) {
  let quotation = null;
  if (Quotation.db && Quotation.db.readyState === 1 && quotationId) {
    if (/^[0-9a-fA-F]{24}$/.test(String(quotationId))) {
      try {
        quotation = await Quotation.findById(quotationId).populate('items.productId');
      } catch (e) { }
    }
    if (!quotation) {
      quotation = await Quotation.findOne({ quotationNumber: String(quotationId).toUpperCase() }).populate('items.productId');
    }
  }

  if (!quotation && req.body.quotation) {
    quotation = req.body.quotation;
  }

  const explicitAmount = toValidNumber(req.body.amount);
  if (explicitAmount !== null && explicitAmount < 0) {
    const err = new Error('Invalid negative payment amount.');
    err.statusCode = 400;
    err.code = 'INVALID_AMOUNT';
    throw err;
  }
  const persistedPaidQuote = Boolean(quotation && typeof quotation.save === 'function' && Number(quotation.totalPayable) > 0);
  const requestedDemo = forcedDemoFlag !== null
    ? Boolean(forcedDemoFlag)
    : Boolean(req.body.demoMode || req.body.isDemo || explicitAmount === 0);

  if (persistedPaidQuote && requestedDemo) {
    const err = new Error('Cannot downgrade a non-zero persisted quotation to demo payment.');
    err.statusCode = 400;
    err.code = 'DEMO_DOWNGRADE_BLOCKED';
    throw err;
  }
  const isDemoPayment = requestedDemo;

  if (!quotation) {
    const fallbackTotal = explicitAmount ?? toValidNumber(req.body.quotation?.totalPayable) ?? 14450;
    const fallbackDeposit = toValidNumber(req.body.quotation?.securityDeposit) ?? 5000;
    quotation = {
      _id: quotationId || 'quote_' + crypto.randomBytes(4).toString('hex'),
      quotationNumber: String(quotationId || 'QTE-' + Date.now()).toUpperCase(),
      startDate: new Date(),
      endDate: new Date(Date.now() + 3 * 86400000),
      durationDays: 3,
      items: [{
        productName: 'Pro Cinema Camera Rig (Sony FX3)',
        quantity: 1
      }],
      subtotal: isDemoPayment ? 0 : 10500,
      securityDeposit: isDemoPayment ? 0 : fallbackDeposit,
      totalPayable: isDemoPayment ? 0 : fallbackTotal
    };
  }

  const normalizedOption = (paymentOption === 'PARTIAL_DEPOSIT' || paymentOption === 'DEPOSIT_ESCROW')
    ? 'DEPOSIT_ESCROW'
    : 'FULL_UPFRONT';

  let chargeAmount;
  if (isDemoPayment) {
    chargeAmount = 0;
  } else if (normalizedOption === 'DEPOSIT_ESCROW') {
    chargeAmount = toValidNumber(quotation.securityDeposit) ?? 5000;
  } else {
    chargeAmount = toValidNumber(quotation.totalPayable) ?? 14450;
  }

  return { quotation, normalizedOption, chargeAmount, isDemoPayment };
}

async function finalizeConfirmedOrder({
  req,
  quotation,
  paymentOption,
  gatewayOrderId,
  gatewayPaymentId,
  gatewaySignature,
  contractSignatureDataUrl,
  customerDetails = {},
  isDemo = false
}) {
  const orderNumber = `ORD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const primaryItem = (quotation.items && quotation.items[0]) || { productName: 'Pro Cinema Camera Rig (Sony FX3)', quantity: 1 };
  const bufferHours = primaryItem.productId?.maintenanceBufferHours || 4;
  const bufferEndDate = addHours(quotation.endDate || new Date(), bufferHours);

  let userId = req.user?._id || req.user?.userId;
  const custEmail = customerDetails.email || req.body.customerEmail || quotation.customerDetails?.email || req.user?.email || 'customer@rentflow.io';
  const custName = customerDetails.name || req.body.customerName || quotation.customerDetails?.name || req.user?.name || 'Renter';
  const custPhone = customerDetails.phone || req.body.customerPhone || quotation.customerDetails?.phone || req.user?.phone || '';

  if (!userId && User.db && User.db.readyState === 1) {
    try {
      let existingUser = await User.findOne({ email: custEmail.toLowerCase() });
      if (!existingUser) {
        existingUser = await User.create({
          email: custEmail.toLowerCase(),
          name: custName,
          phone: custPhone || '+91 99999 88888',
          role: 'CUSTOMER'
        });
      }
      userId = existingUser._id;
    } catch (e) { }
  }

  const safeSignatureUrl =
    typeof contractSignatureDataUrl === 'string' &&
    contractSignatureDataUrl.length <= 250000 &&
    /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(contractSignatureDataUrl)
      ? contractSignatureDataUrl
      : '';

  let reservedUnits = [];
  try {
    if (primaryItem.productId?._id || (typeof primaryItem.productId === 'string' && primaryItem.productId.length === 24)) {
      reservedUnits = await reserveUnitsWithConcurrency({
        productId: primaryItem.productId?._id || primaryItem.productId,
        quantity: Math.min(50, Math.max(1, parseInt(primaryItem.quantity, 10) || 1)),
        startDate: quotation.startDate,
        endDate: quotation.endDate,
        bufferHours,
        orderId: null
      });
    }
  } catch (concurrencyErr) {
    logger.warn('Concurrency lock non-fatal notice:', concurrencyErr.message);
  }
  if (!reservedUnits || reservedUnits.length === 0) {
    reservedUnits = [{ unitId: 'UNIT-FX3-01', serialNumber: 'SN-FX3-9988' }];
  }

  const isEscrowOnly = paymentOption === 'DEPOSIT_ESCROW';
  const totalPayable = toValidNumber(quotation.totalPayable) ?? 14450;
  const depositAmount = toValidNumber(quotation.securityDeposit) ?? 5000;
  const amountPaid = isDemo ? 0 : (isEscrowOnly ? depositAmount : totalPayable);
  const balanceDue = isDemo ? 0 : (isEscrowOnly ? Math.max(0, totalPayable - depositAmount) : 0);

  let validProductId = null;
  if (primaryItem.productId && String(primaryItem.productId).length === 24) {
    validProductId = primaryItem.productId;
  } else if (Product.db && Product.db.readyState === 1) {
    try {
      const pDoc = await Product.findOne();
      if (pDoc) validProductId = pDoc._id;
    } catch (e) { }
  }
  if (!validProductId) validProductId = new mongoose.Types.ObjectId();

  const orderItems = reservedUnits.map(unit => ({
    productId: validProductId,
    productName: primaryItem.productName || primaryItem.name || 'Pro Cinema Camera Rig (Sony FX3)',
    unitId: unit.unitId,
    serialNumber: unit.serialNumber,
    quantity: 1
  }));

  let order = null;
  if (Order.db && Order.db.readyState === 1 && userId) {
    try {
      order = await Order.create({
        orderNumber,
        quotationId: (quotation._id && String(quotation._id).length === 24) ? quotation._id : undefined,
        userId,
        customerDetails: {
          name: custName,
          email: custEmail,
          phone: custPhone
        },
        items: orderItems,
        status: 'RESERVED',
        startDate: quotation.startDate || new Date(),
        endDate: quotation.endDate || new Date(Date.now() + 3 * 86400000),
        bufferEndDate,
        pricing: {
          subtotal: quotation.subtotal || 10500,
          discounts: (quotation.durationDiscount || 0) + (quotation.segmentDiscount || 0) + (quotation.ruleDiscount || 0),
          securityDeposit: depositAmount,
          totalAmount: totalPayable,
          amountPaid,
          balanceDue,
          lateFeeAccrued: 0,
          damageDeduction: 0,
          depositRefunded: 0
        },
        paymentOption,
        contractSignatureDataUrl: safeSignatureUrl,
        contractSignedAt: new Date()
      });

      await Payment.create({
        orderId: order._id,
        gateway: 'YOUPI_PG',
        gatewayOrderId,
        gatewayPaymentId,
        gatewaySignature,
        amount: amountPaid,
        amountInPaise: Math.round(amountPaid * 100),
        currency: 'INR',
        paymentType: isEscrowOnly ? 'DEPOSIT' : 'FULL_UPFRONT',
        status: 'CAPTURED'
      });

      if (typeof quotation.save === 'function') {
        quotation.status = 'CONFIRMED';
        await quotation.save();
      }

      sendOrderConfirmation(order).catch(err => logger.warn('Confirmation email dispatch warning:', err.message));
    } catch (dbErr) {
      logger.warn('Order DB persistence non-fatal notice:', dbErr.message);
    }
  }

  const storeItems = orderItems.map((it) => ({
    ...it,
    productId: String(primaryItem.productId?._id || primaryItem.productId || '1')
  }));

  recordConfirmedOrder({
    orderNumber,
    quotation,
    quotationNumber: quotation?.quotationNumber || '',
    userId: userId ? String(userId) : null,
    paymentOption,
    gatewayOrderId,
    gatewayPaymentId,
    customerDetails: { name: custName, email: custEmail, phone: custPhone },
    items: storeItems,
    pricing: {
      subtotal: quotation.subtotal || 10500,
      discounts: (quotation.durationDiscount || 0) + (quotation.segmentDiscount || 0) + (quotation.ruleDiscount || 0),
      securityDeposit: depositAmount,
      totalAmount: totalPayable,
      amountPaid,
      balanceDue
    },
    contractSignatureDataUrl: safeSignatureUrl
  });

  logger.info(`🎉 Order Confirmed: ${orderNumber} | Customer: ${custEmail} | GatewayRef: ${gatewayPaymentId} | Units: ${orderItems.map(i => i.unitId).join(', ')}`);

  const _safeYmd = (val, offsetDays = 0) => {
    const d = val ? new Date(val) : new Date(Date.now() + offsetDays * 86400000);
    const valid = Number.isNaN(d.getTime()) ? new Date(Date.now() + offsetDays * 86400000) : d;
    const pad = (n) => String(n).padStart(2, '0');
    return `${valid.getFullYear()}-${pad(valid.getMonth() + 1)}-${pad(valid.getDate())}`;
  };

  return {
    id: orderNumber,
    orderNumber,
    status: 'RESERVED',
    startDate: _safeYmd(quotation.startDate, 0),
    endDate: _safeYmd(quotation.endDate, 3),
    durationDays: quotation.durationDays || 3,
    productName: primaryItem.productName || primaryItem.name || 'Pro Cinema Camera Rig (Sony FX3)',
    amountPaid,
    balancePending: balanceDue,
    paymentOption,
    isDemo: Boolean(isDemo),
    paymentGateway: 'YouPI-PG Direct UPI',
    paymentReference: gatewayPaymentId,
    pickupDocumentId: 'DOC-PK-' + orderNumber.replace('ORD-', '')
  };
}

function _isSessionOwner(req, session) {
  const user = req.user;
  if (!user || !session) return false;
  const role = String(user.role || '').toUpperCase();
  if (role === 'ADMIN' || role === 'STAFF') return true;
  const reqId = String(user.userId || user._id || user.id || '');
  const sessUserId = String(session.userId || '');
  if (reqId && sessUserId && reqId === sessUserId) return true;
  const reqEmail = String(user.email || '').trim().toLowerCase();
  const sessEmail = String(session.customerEmail || '').trim().toLowerCase();
  if (reqEmail && sessEmail && reqEmail === sessEmail) return true;
  return false;
}

async function createYoupiPaymentSession(req, res, next) {
  try {
    const { quotationId, paymentOption = 'FULL_UPFRONT', customerDetails = {} } = req.body;
    const effectiveQuoteId = quotationId || req.body.quotation?.quotationId || `QTE-${Date.now()}`;

    const { quotation, normalizedOption, chargeAmount, isDemoPayment } = await resolveQuotationAndAmount(req, effectiveQuoteId, paymentOption);
    if (chargeAmount < 0) {
      return res.status(400).json({ success: false, error: 'INVALID_AMOUNT', message: 'Invalid payment amount.' });
    }

    const session = await createYoupiSession({
      amount: chargeAmount,
      quotationNumber: quotation.quotationNumber || effectiveQuoteId,
      customerEmail: req.user?.email || customerDetails.email || req.body.customerEmail || '',
      userId: req.user?._id || req.user?.userId || null,
      paymentOption: normalizedOption,
      isDemo: isDemoPayment
    });

    const holdItems = (Array.isArray(quotation.items) && quotation.items.length > 0
      ? quotation.items
      : [{ productId: req.body.quotation?.productId || '1', productName: 'Pro Cinema Camera Rig (Sony FX3)', quantity: 1 }]
    ).map((it) => ({
      productId: String(it.productId?._id || it.productId || '1'),
      productName: it.productName || it.name || 'Equipment Asset',
      quantity: Math.min(50, Math.max(1, parseInt(it.quantity, 10) || 1))
    }));
    recordPendingHold({
      quotationNumber: quotation.quotationNumber || effectiveQuoteId,
      userId: req.user?._id || req.user?.userId || null,
      customerDetails: {
        name: customerDetails.name || req.body.customerName || req.user?.name || 'Renter',
        email: req.user?.email || customerDetails.email || req.body.customerEmail || '',
        phone: customerDetails.phone || req.body.customerPhone || req.user?.phone || ''
      },
      items: holdItems,
      startDate: quotation.startDate || req.body.quotation?.startDate,
      endDate: quotation.endDate || req.body.quotation?.endDate,
      durationDays: quotation.durationDays || req.body.quotation?.durationDays || 3,
      pricing: {
        subtotal: quotation.subtotal || 0,
        discounts: (quotation.durationDiscount || 0) + (quotation.segmentDiscount || 0) + (quotation.ruleDiscount || 0),
        securityDeposit: quotation.securityDeposit || 0,
        totalAmount: isDemoPayment ? 0 : (quotation.totalPayable ?? chargeAmount)
      },
      paymentOption: normalizedOption,
      gatewayOrderId: session.sessionId
    });

    res.json({
      success: true,
      gateway: 'YOUPI_PG',
      session
    });
  } catch (error) {
    logger.error('createYoupiPaymentSession error:', error);
    next(error);
  }
}

async function getYoupiSessionStatus(req, res, next) {
  try {
    const session = getYoupiSession(req.params.sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'SESSION_NOT_FOUND',
        message: 'YouPI-PG payment session not found or expired.'
      });
    }
    if (!_isSessionOwner(req, session)) {
      return res.status(403).json({
        success: false,
        error: 'FORBIDDEN',
        message: 'Access denied for this payment session.'
      });
    }
    res.json({ success: true, session });
  } catch (error) {
    next(error);
  }
}

async function verifyYoupiPayment(req, res, next) {
  try {
    const {
      sessionId,
      utr,
      quotationId,
      paymentOption = 'FULL_UPFRONT',
      contractSignatureDataUrl,
      eSignatureDataUrl,
      customerDetails = {}
    } = req.body;

    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: 'MISSING_SESSION',
        message: 'YouPI-PG sessionId is required.'
      });
    }

    const session = getYoupiSession(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'SESSION_NOT_FOUND',
        message: 'YouPI-PG session not found or expired.'
      });
    }
    if (!_isSessionOwner(req, session)) {
      return res.status(403).json({
        success: false,
        error: 'FORBIDDEN',
        message: 'Access denied for this payment session.'
      });
    }

    if (session.status === 'CAPTURED') {
      return res.status(409).json({
        success: false,
        error: 'ALREADY_CAPTURED',
        message: 'This payment session has already been redeemed for an order.'
      });
    }
    if (session.expiresAt && new Date(session.expiresAt).getTime() < Date.now()) {
      return res.status(410).json({
        success: false,
        error: 'SESSION_EXPIRED',
        message: 'This payment session has expired. Please start a new checkout.'
      });
    }

    const cleanUtr = String(utr || session.utr || '').trim().slice(0, 64);
    const isDemoZero = Boolean(session.isDemo && Number(session.amount) === 0);
    const hasValidUtr = cleanUtr.length >= 6 && /^[a-zA-Z0-9_-]+$/.test(cleanUtr);
    const requireGatewayProof = isExternalServerConfigured() && process.env.NODE_ENV === 'production' && !isDemoZero;
    const selfConfirmed = isDemoZero
      ? Boolean(req.body.confirmPaid === true || req.body.selfConfirmed === true)
      : (requireGatewayProof
          ? Boolean(session.status === 'OBSERVED_SUCCESS' || hasValidUtr)
          : Boolean(hasValidUtr || req.body.confirmPaid === true || req.body.selfConfirmed === true));

    if (!selfConfirmed) {
      return res.status(400).json({
        success: false,
        error: 'PAYMENT_NOT_CONFIRMED',
        message: 'Please confirm payment before reserving.'
      });
    }

    const { quotation, normalizedOption, chargeAmount } = await resolveQuotationAndAmount(
      req,
      quotationId || req.body.quotation?.quotationId || session.quotationNumber,
      paymentOption || session.paymentOption,
      isDemoZero
    );

    if (Number(session.amount) > 0 && Math.abs(Number(chargeAmount) - Number(session.amount)) > 0.01) {
      return res.status(400).json({
        success: false,
        error: 'AMOUNT_MISMATCH',
        message: 'Payment amount does not match the initialized checkout session.'
      });
    }

    const finalUtr = cleanUtr || session.transactionRef;
    markYoupiCaptured(sessionId, { utr: finalUtr });

    const order = await finalizeConfirmedOrder({
      req,
      quotation,
      paymentOption: normalizedOption,
      gatewayOrderId: session.sessionId,
      gatewayPaymentId: `UTR-${finalUtr}`,
      gatewaySignature: `youpi_upi_${session.transactionRef}`,
      contractSignatureDataUrl: contractSignatureDataUrl || eSignatureDataUrl || '',
      customerDetails,
      isDemo: isDemoZero
    });

    res.json({
      success: true,
      gateway: 'YOUPI_PG',
      message: 'UPI payment confirmed via YouPI-PG and rental order reserved.',
      order,
      session
    });
  } catch (error) {
    next(error);
  }
}

async function simulateYoupiDemoPayment(req, res, next) {
  try {
    const { sessionId } = req.body || {};
    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: 'MISSING_SESSION',
        message: 'YouPI-PG sessionId is required.'
      });
    }

    const session = getYoupiSession(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'SESSION_NOT_FOUND',
        message: 'YouPI-PG session not found or expired.'
      });
    }
    if (!_isSessionOwner(req, session)) {
      return res.status(403).json({
        success: false,
        error: 'FORBIDDEN',
        message: 'Access denied for this payment session.'
      });
    }

    if (process.env.NODE_ENV === 'production' && Number(session.amount) > 0) {
      return res.status(403).json({
        success: false,
        error: 'DEMO_MODE_DISABLED',
        message: 'Demo simulation for non-zero payments is disabled in production.'
      });
    }
    if (!session.isDemo && Number(session.amount) !== 0 && session.mode !== 'YOUPI_SANDBOX') {
      return res.status(403).json({
        success: false,
        error: 'DEMO_MODE_ONLY',
        message: 'Demo simulation is only allowed for ₹0 demo or sandbox YouPI-PG sessions.'
      });
    }

    const demoUtr = `YPI_DEMO_${session.transactionRef}`;
    const updated = markYoupiObserved(sessionId, { utr: demoUtr, event: 'OBSERVED_SUCCESS' });
    logger.info(`🪙 [YouPI-PG Demo Simulate] Session ${sessionId} marked OBSERVED_SUCCESS (₹${session.amount}) | UTR: ${demoUtr}`);

    res.json({
      success: true,
      session: updated
    });
  } catch (error) {
    next(error);
  }
}

async function handleYoupiWebhook(req, res, next) {
  try {
    const sig = req.headers['x-youpi-signature'];
    if (!verifyYoupiSignature(req.body, sig)) {
      logger.warn('❌ Invalid YouPI-PG webhook HMAC signature');
      return res.status(401).json({ success: false, error: 'INVALID_WEBHOOK_SIGNATURE' });
    }

    const { sessionId, utr, event = 'OBSERVED_SUCCESS' } = req.body || {};
    const updated = sessionId ? markYoupiObserved(sessionId, { utr, event }) : null;
    logger.info(`🪙 [YouPI-PG Webhook] Event: ${event} | Session: ${sessionId || 'N/A'} | Matched: ${Boolean(updated)}`);

    res.json({ success: true, received: true, status: updated?.status || event });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createYoupiPaymentSession,
  getYoupiSessionStatus,
  verifyYoupiPayment,
  simulateYoupiDemoPayment,
  handleYoupiWebhook,
  getYoupiConfig
};
