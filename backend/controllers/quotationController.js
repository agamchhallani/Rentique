const crypto = require('crypto');
const mongoose = require('mongoose');
const Quotation = require('../models/Quotation');
const Product = require('../models/Product');
const { SEED_PRODUCTS } = require('../seed/seedData');
const orderStore = require('../services/orderStore');
const { calculatePrice } = require('../services/pricingEngine');
const logger = require('../utils/logger');

const fallbackQuotations = new Map();

async function createQuotation(req, res, next) {
  try {
    const {
      productId: rawProductId,
      items: bodyItems,
      startDate,
      endDate,
      quantity: rawQuantity = 1,
      selectedAccessories = [],
      customerSegment = 'Standard',
      customerDetails = {}
    } = req.body;

    const productId = rawProductId || (Array.isArray(bodyItems) && bodyItems[0]?.productId);
    const rawQty = rawQuantity || (Array.isArray(bodyItems) && bodyItems[0]?.quantity) || 1;
    const quantity = Math.min(1000, Math.max(1, parseInt(rawQty, 10) || 1));

    if (!productId || !startDate || !endDate) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_INPUT',
        message: 'productId, startDate, and endDate are required.'
      });
    }

    let product = null;
    if (Product.db && Product.db.readyState === 1) {
      if (mongoose.Types.ObjectId.isValid(productId)) {
        product = await Product.findById(productId);
      }
      if (!product) {
        product = await Product.findOne({ sku: String(productId) });
      }
    }

    if (!product) {
      const catalogList = orderStore.getAllCatalogProducts();
      const targetId = String(productId).trim();
      const match = catalogList.find(
        (p) =>
          String(p.id) === targetId ||
          String(p._id) === targetId ||
          String(p.sku || '').toUpperCase() === targetId.toUpperCase()
      );
      if (match) {
        product = { _id: String(match.id || targetId), ...match };
      } else {
        const idx = Number(targetId);
        if (Number.isInteger(idx) && idx >= 1 && idx <= SEED_PRODUCTS.length) {
          product = { _id: targetId, ...SEED_PRODUCTS[idx - 1] };
        }
      }
    }

    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'PRODUCT_NOT_FOUND',
        message: `Product not found: ${productId}`
      });
    }

    const segment = req.user?.customerSegment || customerSegment || 'Standard';

    const safeAccessories = Array.isArray(selectedAccessories)
      ? selectedAccessories
          .slice(0, 20)
          .map(a => (typeof a === 'string' ? a.trim().slice(0, 80) : (a && typeof a === 'object' ? { id: String(a.id || '').slice(0, 40), name: String(a.name || '').slice(0, 80), dailyRate: Number(a.dailyRate) || 0 } : null)))
          .filter(Boolean)
      : [];

    const pricing = await calculatePrice({
      product,
      startDate,
      endDate,
      quantity,
      customerSegment: segment,
      selectedAccessories: safeAccessories
    });

    const quotationNumber = `QT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    let quotation = null;
    const rawUid = req.user?._id || req.user?.userId || null;
    const validUserId = rawUid && mongoose.Types.ObjectId.isValid(String(rawUid)) ? rawUid : null;
    const validProductId = product._id && mongoose.Types.ObjectId.isValid(String(product._id)) ? product._id : null;

    if (Quotation.db && Quotation.db.readyState === 1 && validProductId) {
      try {
        quotation = await Quotation.create({
          quotationNumber,
          userId: validUserId,
          customerDetails: {
            name: customerDetails.name || req.user?.name || 'Guest Renter',
            email: customerDetails.email || req.user?.email || '',
            phone: customerDetails.phone || req.user?.phone || ''
          },
          items: [{
            productId: validProductId,
            productName: product.name,
            quantity: pricing.quantity,
            durationDays: pricing.durationDays,
            dailyRate: pricing.dailyRate,
            baseAmount: pricing.grossRental,
            discountAmount: pricing.totalDiscounts,
            depositAmount: pricing.securityDeposit,
            lineTotal: pricing.netRentalFee,
            accessories: safeAccessories
          }],
          subtotal: pricing.subtotal,
          durationDiscount: pricing.durationTier?.discount || 0,
          segmentDiscount: pricing.segment?.discount || 0,
          ruleDiscount: pricing.promotionalRule?.discount || 0,
          securityDeposit: pricing.securityDeposit,
          totalPayable: pricing.totalPayable,
          startDate: new Date(startDate),
          endDate: new Date(endDate),
          status: 'DRAFT',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
        });
      } catch (dbErr) {
        logger.warn(`Quotation DB persist skipped (using fallback store): ${dbErr.message}`);
      }
    }

    const fallbackRecord = {
      _id: quotation?._id || quotationNumber,
      quotationId: quotation?._id || quotationNumber,
      quotationNumber,
      userId: req.user?._id || req.user?.userId || null,
      customerDetails: {
        name: customerDetails.name || req.user?.name || 'Guest Renter',
        email: customerDetails.email || req.user?.email || '',
        phone: customerDetails.phone || req.user?.phone || ''
      },
      items: [{
        productId: product._id,
        productName: product.name,
        name: product.name,
        category: product.category || 'Rental Fleet',
        quantity: pricing.quantity,
        durationDays: pricing.durationDays,
        dailyRate: pricing.dailyRate,
        baseAmount: pricing.grossRental,
        discountAmount: pricing.totalDiscounts,
        depositAmount: pricing.securityDeposit,
        lineTotal: pricing.netRentalFee,
        accessories: safeAccessories
      }],
      subtotal: pricing.subtotal,
      durationDays: pricing.durationDays,
      durationDiscount: pricing.durationTier?.discount || 0,
      segmentDiscount: (pricing.durationTier?.discount || 0) + (pricing.segment?.discount || 0),
      ruleDiscount: pricing.promotionalRule?.discount || 0,
      securityDeposit: pricing.securityDeposit,
      totalPayable: pricing.totalPayable,
      startDate: !Number.isNaN(new Date(startDate).getTime()) ? new Date(startDate).toISOString().split('T')[0] : '',
      endDate: !Number.isNaN(new Date(endDate).getTime()) ? new Date(endDate).toISOString().split('T')[0] : '',
      status: 'DRAFT'
    };

    while (fallbackQuotations.size >= 2000) {
      const oldestKey = fallbackQuotations.keys().next().value;
      if (!oldestKey) break;
      fallbackQuotations.delete(oldestKey);
    }
    fallbackQuotations.set(String(quotationNumber).toUpperCase(), fallbackRecord);
    if (quotation?._id) {
      fallbackQuotations.set(String(quotation._id).toUpperCase(), fallbackRecord);
    }

    orderStore.recordPendingHold({
      quotationNumber,
      userId: validUserId || req.user?._id || req.user?.userId || null,
      customerDetails: fallbackRecord.customerDetails,
      items: fallbackRecord.items,
      startDate,
      endDate,
      durationDays: pricing.durationDays,
      pricing: {
        subtotal: pricing.subtotal,
        discounts: (pricing.durationTier?.discount || 0) + (pricing.segment?.discount || 0) + (pricing.promotionalRule?.discount || 0),
        securityDeposit: pricing.securityDeposit,
        totalAmount: pricing.totalPayable
      }
    });

    res.json({
      success: true,
      quotationId: quotation?._id || quotationNumber,
      quotationNumber,
      quotation: fallbackRecord,
      pricing
    });
  } catch (error) {
    next(error);
  }
}

async function getQuotationById(req, res, next) {
  try {
    const { id } = req.params;

    let quotation = null;
    if (Quotation.db && Quotation.db.readyState === 1) {
      if (id.match(/^[0-9a-fA-F]{24}$/)) {
        quotation = await Quotation.findById(id).populate('items.productId').lean();
      } else {
        quotation = await Quotation.findOne({ quotationNumber: id.toUpperCase() }).populate('items.productId').lean();
      }
    }

    if (!quotation) {
      quotation = fallbackQuotations.get(String(id).toUpperCase()) || null;
    }

    if (!quotation) {
      return res.status(404).json({
        success: false,
        error: 'QUOTATION_NOT_FOUND',
        message: `Quotation not found with identifier: ${id}`
      });
    }

    const qEmail = String(quotation.customerDetails?.email || '').trim().toLowerCase();
    const qUserId = quotation.userId ? String(quotation.userId) : '';
    const reqRole = String(req.user?.role || '').toUpperCase();
    const reqUserId = String(req.user?._id || req.user?.userId || '');
    const reqEmail = String(req.user?.email || '').trim().toLowerCase();
    const isOwnerOrAdmin = reqRole === 'ADMIN' || reqRole === 'STAFF'
      || (qUserId && reqUserId && qUserId === reqUserId)
      || (qEmail && reqEmail && qEmail === reqEmail);

    const safeQuotation = (!isOwnerOrAdmin && (qUserId || qEmail))
      ? { ...quotation, customerDetails: { name: 'Renter', email: '', phone: '' } }
      : quotation;

    res.json({
      success: true,
      quotation: safeQuotation
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createQuotation,
  getQuotationById
};
