const crypto = require('crypto');
const Pricelist = require('../models/Pricelist');
const DiscountRule = require('../models/DiscountRule');
const Product = require('../models/Product');
const { SEED_PRODUCTS } = require('../seed/seedData');
const orderStore = require('../services/orderStore');
const { calculatePrice, DEFAULT_DURATION_TIERS, SEGMENT_DISCOUNTS } = require('../services/pricingEngine');

const fallbackPricelists = [
  {
    id: 'pl-vip-10',
    name: 'VIP Collector Preferred Tier',
    segment: 'VIP',
    discountPercent: 10,
    validFrom: '2026-01-01',
    validTo: '2026-12-31',
    validity: '2026-01-01 to 2026-12-31',
    status: 'ACTIVE',
    rulesCount: 4,
    description: '10% member markdown across all curated Rentique fleet tiers.'
  },
  {
    id: 'pl-corp-15',
    name: 'Corporate & Studio Rate Card',
    segment: 'Corporate',
    discountPercent: 15,
    validFrom: '2026-01-01',
    validTo: '2026-12-31',
    validity: '2026-01-01 to 2026-12-31',
    status: 'ACTIVE',
    rulesCount: 4,
    description: '15% commercial rate sheet with Corporate deposit waiver under MSA.'
  },
  {
    id: 'pl-std-0',
    name: 'Standard Retail Rack Rate',
    segment: 'Standard',
    discountPercent: 0,
    validFrom: '2026-01-01',
    validTo: '2026-12-31',
    validity: 'Active Year-Round',
    status: 'ACTIVE',
    rulesCount: 4,
    description: 'Baseline daily pricing with automatic 10% / 18% / 25% multi-day tiers.'
  }
];

const fallbackDiscountRules = [
  {
    id: 'rule-weekend-10',
    name: '3+ Day Production Saver',
    type: 'PERCENTAGE',
    value: 10,
    targetSegment: 'ALL',
    targetCategory: 'All Categories',
    minDurationDays: 3,
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    status: 'ACTIVE',
    description: 'Automatic 10% multi-day reduction starting day 3.'
  },
  {
    id: 'rule-weekly-18',
    name: 'Weekly Shoot & Event Saver',
    type: 'PERCENTAGE',
    value: 18,
    targetSegment: 'ALL',
    targetCategory: 'All Categories',
    minDurationDays: 7,
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    status: 'ACTIVE',
    description: '18% markdown unlocked for bookings of 7+ days.'
  },
  {
    id: 'rule-ext-25',
    name: 'Extended Lease Quarter-Off',
    type: 'PERCENTAGE',
    value: 25,
    targetSegment: 'ALL',
    targetCategory: 'All Categories',
    minDurationDays: 14,
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    status: 'ACTIVE',
    description: '25% long-term discount on 14+ day studio and furnishing leases.'
  }
];

function fmtDate(val, fallback = '2026-12-31') {
  if (!val) return fallback;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toISOString().split('T')[0];
}

function resolveCatalogProduct(productId) {
  const catalog = orderStore.getAllCatalogProducts().length > 0
    ? orderStore.getAllCatalogProducts()
    : (SEED_PRODUCTS || []);

  if (productId) {
    const target = String(productId).trim();
    const matched = catalog.find(
      p => String(p.id) === target || String(p._id) === target || String(p.sku || '').toUpperCase() === target.toUpperCase()
    );
    if (matched) return matched;
    const idx = Number(target);
    if (Number.isInteger(idx) && idx >= 1 && idx <= catalog.length) {
      return catalog[idx - 1];
    }
  }
  return catalog[0] || {
    id: '1',
    _id: 'prod_preview',
    name: 'Pro Cinema Camera Rig (Sony FX3)',
    category: 'Cinema & Video',
    dailyRate: 3500,
    hourlyRate: 500,
    weeklyRate: 18000,
    monthlyRate: 65000,
    securityDeposit: 5000,
    maintenanceBufferHours: 4
  };
}

async function calculatePreview(req, res, next) {
  try {
    const body = req.body || {};
    const productId = body.productId;
    const durationDays = Math.max(1, Number(body.durationDays) || 3);
    const quantity = Math.max(1, Number(body.quantity) || 1);
    const effectiveSegment = body.customerSegment || body.segment || 'Standard';
    const selectedAccessories = body.selectedAccessories || [];

    let product = null;
    if (productId && Product.db && Product.db.readyState === 1) {
      if (String(productId).match(/^[0-9a-fA-F]{24}$/)) {
        product = await Product.findById(productId).lean();
      } else {
        product = await Product.findOne({ sku: String(productId).toUpperCase() }).lean();
      }
    }
    if (!product) {
      product = resolveCatalogProduct(productId);
    }

    const startDate = new Date();
    const endDate = new Date(startDate.getTime() + durationDays * 24 * 60 * 60 * 1000);

    const breakdown = await calculatePrice({
      product,
      startDate,
      endDate,
      quantity,
      customerSegment: effectiveSegment,
      selectedAccessories
    });

    const dailyRate = Number(product.dailyRate || product.price || breakdown.dailyRate || 3500);
    const rawBaseTotal = dailyRate * durationDays * quantity;
    const durTierPct = durationDays >= 14 ? 25 : (durationDays >= 7 ? 18 : (durationDays >= 3 ? 10 : 0));
    const activeTierLabel = durationDays >= 14 ? 'Extended Lease (25% Off)' : (durationDays >= 7 ? 'Weekly Saver (18% Off)' : (durationDays >= 3 ? 'Multi-Day (10% Off)' : 'Standard Daily'));

    const matchedRule = fallbackDiscountRules
      .filter(r => r.status === 'ACTIVE' && durationDays >= (r.minDurationDays || 1) && (r.targetSegment === 'ALL' || r.targetSegment === effectiveSegment))
      .sort((a, b) => Number(b.value) - Number(a.value))[0] || null;

    const recommendation = durationDays < 7
      ? {
          targetDays: durationDays < 3 ? 3 : 7,
          message: durationDays < 3
            ? 'Extend to 3 days to unlock 10% Multi-Day Discount.'
            : 'Extend to 7 days to unlock 18% Weekly Saver tier!'
        }
      : null;

    const calculation = {
      productName: product.name,
      quantity,
      baseRatePerDay: dailyRate,
      durationDays,
      rawBaseTotal,
      activeTier: activeTierLabel,
      segmentDiscountPercent: breakdown.segment?.percent ?? (SEGMENT_DISCOUNTS[effectiveSegment] || 0),
      segmentDiscountAmount: breakdown.segment?.discount ?? 0,
      ruleDiscountAmount: breakdown.durationTier?.discount ?? (durTierPct > 0 ? Math.round(rawBaseTotal * durTierPct / 100) : 0),
      appliedRule: breakdown.promotionalRule || (matchedRule ? { name: matchedRule.name } : (durTierPct > 0 ? { name: activeTierLabel } : null)),
      netRentalAmount: breakdown.netRentalFee ?? Math.max(0, rawBaseTotal - (breakdown.totalDiscounts || 0)),
      securityDeposit: breakdown.securityDeposit ?? ((Number(product.securityDeposit) || 0) * quantity),
      depositStatusNote: effectiveSegment === 'Corporate'
        ? 'Corporate MSA waiver applied (₹0 escrow).'
        : '100% refundable escrow held until post-return check.',
      recommendation
    };

    res.json({
      success: true,
      breakdown,
      calculation
    });
  } catch (error) {
    next(error);
  }
}

async function getPricelistsOverview(req, res, next) {
  try {
    let pricelists = [];
    let rules = [];
    let products = [];

    if (Pricelist.db && Pricelist.db.readyState === 1) {
      const dbPl = await Pricelist.find().sort({ createdAt: -1 }).lean();
      const dbRules = await DiscountRule.find().sort({ createdAt: -1 }).lean();
      pricelists = dbPl.map(p => ({
        ...p,
        id: String(p._id),
        validFrom: fmtDate(p.validFrom),
        validTo: fmtDate(p.validTo),
        validity: `${fmtDate(p.validFrom)} to ${fmtDate(p.validTo)}`,
        status: p.status || (p.isActive === false ? 'INACTIVE' : 'ACTIVE'),
        rulesCount: (p.durationRules && p.durationRules.length) || 4
      }));
      rules = dbRules.map(r => ({
        ...r,
        id: String(r._id),
        startDate: fmtDate(r.startDate),
        endDate: fmtDate(r.endDate),
        status: r.status || (r.isActive === false ? 'INACTIVE' : 'ACTIVE')
      }));
    }

    if (pricelists.length === 0) pricelists = [...fallbackPricelists];
    if (rules.length === 0) rules = [...fallbackDiscountRules];

    if (Product.db && Product.db.readyState === 1) {
      const dbProds = await Product.find({ isRentable: true }).lean();
      products = dbProds.map(p => ({ ...p, id: String(p._id) }));
    }
    if (products.length === 0) {
      products = orderStore.getAllCatalogProducts();
    }

    const summary = {
      totalPricelists: pricelists.length,
      activePricelists: pricelists.filter(p => p.status === 'ACTIVE').length,
      scheduledPricelists: pricelists.filter(p => p.status === 'SCHEDULED').length,
      activeDiscountRules: rules.filter(r => r.status === 'ACTIVE').length
    };

    res.json({
      success: true,
      summary,
      defaultDurationTiers: DEFAULT_DURATION_TIERS,
      segmentBaseDiscounts: SEGMENT_DISCOUNTS,
      pricelists,
      discountRules: rules,
      promotions: rules,
      products
    });
  } catch (error) {
    next(error);
  }
}

async function createPricelist(req, res, next) {
  try {
    const { name, segment, discountPercent, validFrom, validTo, durationRules, description } = req.body || {};
    const cleanName = String(name || '').trim().slice(0, 120);
    if (!cleanName) {
      return res.status(400).json({ success: false, error: 'INVALID_NAME', message: 'Pricelist name is required.' });
    }
    const discPct = Number(discountPercent ?? 0);
    if (!Number.isFinite(discPct) || discPct < 0 || discPct > 100) {
      return res.status(400).json({ success: false, error: 'INVALID_DISCOUNT', message: 'discountPercent must be between 0 and 100.' });
    }
    if (validFrom && validTo && new Date(validFrom) > new Date(validTo)) {
      return res.status(400).json({ success: false, error: 'INVALID_DATE_RANGE', message: 'validFrom must be before or equal to validTo.' });
    }

    if (Pricelist.db && Pricelist.db.readyState === 1) {
      const pricelist = await Pricelist.create({
        name: cleanName,
        segment: segment || 'ALL',
        discountPercent: discPct,
        validFrom: validFrom ? new Date(validFrom) : new Date(),
        validTo: validTo ? new Date(validTo) : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        durationRules: durationRules || []
      });
      return res.json({ success: true, message: 'Pricelist created successfully.', pricelist: { ...pricelist.toObject(), id: String(pricelist._id) } });
    }

    const vf = fmtDate(validFrom, '2026-01-01');
    const vt = fmtDate(validTo, '2026-12-31');
    const created = {
      id: `pl-${crypto.randomBytes(3).toString('hex')}`,
      name: cleanName || 'Custom Pricelist',
      segment: segment || 'Standard',
      discountPercent: Number(discountPercent) || 0,
      validFrom: vf,
      validTo: vt,
      validity: `${vf} to ${vt}`,
      status: 'ACTIVE',
      rulesCount: 4,
      description: description || 'Configured segment rate terms.'
    };
    fallbackPricelists.unshift(created);
    res.json({ success: true, message: 'Pricelist created successfully.', pricelist: created });
  } catch (error) {
    next(error);
  }
}

async function updatePricelist(req, res, next) {
  try {
    const { id } = req.params;
    const { name, segment, discountPercent, validFrom, validTo, description } = req.body || {};
    if (discountPercent !== undefined) {
      const d = Number(discountPercent);
      if (!Number.isFinite(d) || d < 0 || d > 100) {
        return res.status(400).json({ success: false, error: 'INVALID_DISCOUNT', message: 'discountPercent must be between 0 and 100.' });
      }
    }

    if (Pricelist.db && Pricelist.db.readyState === 1 && /^[0-9a-fA-F]{24}$/.test(id)) {
      const updated = await Pricelist.findByIdAndUpdate(
        id,
        {
          ...(name !== undefined ? { name } : {}),
          ...(segment !== undefined ? { segment } : {}),
          ...(discountPercent !== undefined ? { discountPercent: Number(discountPercent) } : {}),
          ...(validFrom ? { validFrom: new Date(validFrom) } : {}),
          ...(validTo ? { validTo: new Date(validTo) } : {})
        },
        { new: true }
      ).lean();
      if (!updated) return res.status(404).json({ success: false, error: 'Pricelist not found' });
      return res.json({ success: true, message: 'Pricelist updated successfully.', pricelist: { ...updated, id: String(updated._id) } });
    }

    const pl = fallbackPricelists.find(p => String(p.id) === String(id));
    if (!pl) return res.status(404).json({ success: false, error: 'Pricelist not found' });
    if (name !== undefined) pl.name = name;
    if (segment !== undefined) pl.segment = segment;
    if (discountPercent !== undefined) pl.discountPercent = Number(discountPercent) || 0;
    if (validFrom) pl.validFrom = fmtDate(validFrom);
    if (validTo) pl.validTo = fmtDate(validTo);
    pl.validity = `${pl.validFrom} to ${pl.validTo}`;
    if (description !== undefined) pl.description = description;

    res.json({ success: true, message: 'Pricelist updated successfully.', pricelist: pl });
  } catch (error) {
    next(error);
  }
}

async function duplicatePricelist(req, res, next) {
  try {
    const { id } = req.params;
    if (Pricelist.db && Pricelist.db.readyState === 1 && /^[0-9a-fA-F]{24}$/.test(id)) {
      const src = await Pricelist.findById(id).lean();
      if (!src) return res.status(404).json({ success: false, error: 'Pricelist not found' });
      const copy = await Pricelist.create({
        name: `${src.name} (Copy)`,
        segment: src.segment,
        discountPercent: src.discountPercent,
        validFrom: src.validFrom,
        validTo: src.validTo,
        durationRules: src.durationRules || []
      });
      return res.json({ success: true, message: `Duplicated "${src.name}".`, pricelist: { ...copy.toObject(), id: String(copy._id) } });
    }

    const src = fallbackPricelists.find(p => String(p.id) === String(id));
    if (!src) return res.status(404).json({ success: false, error: 'Pricelist not found' });
    const copy = {
      ...src,
      id: `pl-${crypto.randomBytes(3).toString('hex')}`,
      name: `${src.name} (Copy)`
    };
    fallbackPricelists.unshift(copy);
    res.json({ success: true, message: `Duplicated "${src.name}".`, pricelist: copy });
  } catch (error) {
    next(error);
  }
}

async function togglePricelistStatus(req, res, next) {
  try {
    const { id } = req.params;
    if (Pricelist.db && Pricelist.db.readyState === 1 && /^[0-9a-fA-F]{24}$/.test(id)) {
      const pl = await Pricelist.findById(id);
      if (!pl) return res.status(404).json({ success: false, error: 'Pricelist not found' });
      pl.isActive = !pl.isActive;
      await pl.save();
      return res.json({ success: true, pricelist: { ...pl.toObject(), id: String(pl._id), status: pl.isActive ? 'ACTIVE' : 'INACTIVE' } });
    }

    const pl = fallbackPricelists.find(p => String(p.id) === String(id));
    if (!pl) return res.status(404).json({ success: false, error: 'Pricelist not found' });
    pl.status = pl.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    res.json({ success: true, pricelist: pl });
  } catch (error) {
    next(error);
  }
}

async function createDiscountRule(req, res, next) {
  try {
    const { name, type, value, targetSegment, targetCategory, minDurationDays, startDate, endDate, description } = req.body || {};
    const ruleType = String(type || 'PERCENTAGE').toUpperCase();
    if (ruleType !== 'PERCENTAGE' && ruleType !== 'FIXED') {
      return res.status(400).json({ success: false, error: 'INVALID_RULE_TYPE', message: 'type must be PERCENTAGE or FIXED.' });
    }
    const ruleVal = Number(value ?? 0);
    const maxAllowedVal = ruleType === 'PERCENTAGE' ? 100 : 1000000;
    if (!Number.isFinite(ruleVal) || ruleVal < 0 || ruleVal > maxAllowedVal) {
      return res.status(400).json({ success: false, error: 'INVALID_DISCOUNT', message: `Discount value must be between 0 and ${maxAllowedVal}.` });
    }
    const parsedMinDays = minDurationDays === undefined ? 1 : Number(minDurationDays);
    if (!Number.isFinite(parsedMinDays) || parsedMinDays < 1 || parsedMinDays > 3650) {
      return res.status(400).json({ success: false, error: 'INVALID_DURATION', message: 'minDurationDays must be between 1 and 3650.' });
    }

    if (DiscountRule.db && DiscountRule.db.readyState === 1) {
      const rule = await DiscountRule.create({
        name,
        type: type || 'PERCENTAGE',
        value: Number(value),
        targetSegment: targetSegment || 'ALL',
        targetCategory: targetCategory || 'All Categories',
        minDurationDays: Number(minDurationDays) || 1,
        startDate: startDate ? new Date(startDate) : new Date(),
        endDate: endDate ? new Date(endDate) : new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
      });
      return res.json({ success: true, message: 'Promotional rule created successfully.', rule: { ...rule.toObject(), id: String(rule._id) } });
    }

    const rule = {
      id: `rule-${crypto.randomBytes(3).toString('hex')}`,
      name: String(name || 'Promotional Rule').trim(),
      type: type || 'PERCENTAGE',
      value: Number(value) || 0,
      targetSegment: targetSegment || 'ALL',
      targetCategory: targetCategory || 'All Categories',
      minDurationDays: Number(minDurationDays) || 1,
      startDate: fmtDate(startDate, '2026-01-01'),
      endDate: fmtDate(endDate, '2026-12-31'),
      status: 'ACTIVE',
      description: description || ''
    };
    fallbackDiscountRules.unshift(rule);
    res.json({ success: true, message: 'Promotional rule created successfully.', rule });
  } catch (error) {
    next(error);
  }
}

async function updateDiscountRule(req, res, next) {
  try {
    const { id } = req.params;
    const { name, type, value, targetSegment, targetCategory, minDurationDays, startDate, endDate, description } = req.body || {};
    if (value !== undefined) {
      const v = Number(value);
      const t = String(type || 'PERCENTAGE').toUpperCase();
      if (!Number.isFinite(v) || v < 0 || (t === 'PERCENTAGE' && v > 100)) {
        return res.status(400).json({ success: false, error: 'INVALID_DISCOUNT', message: 'Invalid discount rule value.' });
      }
    }

    if (DiscountRule.db && DiscountRule.db.readyState === 1 && /^[0-9a-fA-F]{24}$/.test(id)) {
      const updated = await DiscountRule.findByIdAndUpdate(
        id,
        {
          ...(name !== undefined ? { name } : {}),
          ...(type !== undefined ? { type } : {}),
          ...(value !== undefined ? { value: Number(value) } : {}),
          ...(targetSegment !== undefined ? { targetSegment } : {}),
          ...(targetCategory !== undefined ? { targetCategory } : {}),
          ...(minDurationDays !== undefined ? { minDurationDays: Number(minDurationDays) } : {}),
          ...(startDate ? { startDate: new Date(startDate) } : {}),
          ...(endDate ? { endDate: new Date(endDate) } : {})
        },
        { new: true }
      ).lean();
      if (!updated) return res.status(404).json({ success: false, error: 'Discount rule not found' });
      return res.json({ success: true, message: 'Discount rule updated.', rule: { ...updated, id: String(updated._id) } });
    }

    const rule = fallbackDiscountRules.find(r => String(r.id) === String(id));
    if (!rule) return res.status(404).json({ success: false, error: 'Discount rule not found' });
    if (name !== undefined) rule.name = name;
    if (type !== undefined) rule.type = type;
    if (value !== undefined) rule.value = Number(value) || 0;
    if (targetSegment !== undefined) rule.targetSegment = targetSegment;
    if (targetCategory !== undefined) rule.targetCategory = targetCategory;
    if (minDurationDays !== undefined) rule.minDurationDays = Number(minDurationDays) || 1;
    if (startDate) rule.startDate = fmtDate(startDate);
    if (endDate) rule.endDate = fmtDate(endDate);
    if (description !== undefined) rule.description = description;

    res.json({ success: true, message: 'Discount rule updated.', rule });
  } catch (error) {
    next(error);
  }
}

async function deleteDiscountRule(req, res, next) {
  try {
    const { id } = req.params;
    if (DiscountRule.db && DiscountRule.db.readyState === 1 && /^[0-9a-fA-F]{24}$/.test(id)) {
      const deleted = await DiscountRule.findByIdAndDelete(id);
      if (!deleted) return res.status(404).json({ success: false, error: 'Discount rule not found' });
      return res.json({ success: true, message: 'Discount rule deleted.' });
    }

    const idx = fallbackDiscountRules.findIndex(r => String(r.id) === String(id));
    if (idx === -1) return res.status(404).json({ success: false, error: 'Discount rule not found' });
    fallbackDiscountRules.splice(idx, 1);
    res.json({ success: true, message: 'Discount rule deleted.' });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  calculatePreview,
  getPricelistsOverview,
  createPricelist,
  updatePricelist,
  duplicatePricelist,
  togglePricelistStatus,
  createDiscountRule,
  updateDiscountRule,
  deleteDiscountRule
};
