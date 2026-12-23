const { calculateDurationInDays, calculateDurationInHours } = require('../utils/dateUtils');
const Pricelist = require('../models/Pricelist');
const DiscountRule = require('../models/DiscountRule');
const logger = require('../utils/logger');

const DEFAULT_DURATION_TIERS = [
  { minDays: 1, maxDays: 2, discountPercent: 0, label: 'Standard Daily Rate' },
  { minDays: 3, maxDays: 6, discountPercent: 10, label: '3-6 Days Tier (10% Off)' },
  { minDays: 7, maxDays: 13, discountPercent: 18, label: 'Weekly Saver Tier (18% Off)' },
  { minDays: 14, maxDays: 9999, discountPercent: 25, label: 'Extended Expedition Tier (25% Off)' }
];

const SEGMENT_DISCOUNTS = {
  Standard: 0,
  VIP: 10,
  Corporate: 15
};

function calculateBaseRental(product, durationDays, durationHours) {
  if (!product || typeof product !== 'object') return 0;
  const dailyRate = Math.max(0, Number(product.dailyRate) || 0);
  const hourlyRate = Math.max(0, Number(product.hourlyRate) || Math.round(dailyRate / 7));
  const weeklyRate = Math.max(0, Number(product.weeklyRate) || dailyRate * 5.5);
  const monthlyRate = Math.max(0, Number(product.monthlyRate) || dailyRate * 20);

  if (durationHours && durationHours < 24) {
    const hourlyTotal = durationHours * hourlyRate;
    return Math.min(hourlyTotal, dailyRate);
  }

  if (durationDays >= 30) {
    const fullMonths = Math.floor(durationDays / 30);
    const remainingDays = durationDays % 30;
    const proratedDaily = monthlyRate / 30;
    return Math.round(fullMonths * monthlyRate + remainingDays * proratedDaily);
  }

  if (durationDays >= 7) {
    const fullWeeks = Math.floor(durationDays / 7);
    const remainingDays = durationDays % 7;
    const weeklyCombo = fullWeeks * weeklyRate + remainingDays * dailyRate;
    const dailyTotal = durationDays * dailyRate;
    return Math.min(weeklyCombo, dailyTotal);
  }

  return durationDays * dailyRate;
}

function getDurationTierDiscount(durationDays, customRules = null) {
  const tiers = (customRules && customRules.length > 0) ? customRules : DEFAULT_DURATION_TIERS;
  for (const tier of tiers) {
    if (durationDays >= tier.minDays && durationDays <= tier.maxDays) {
      return {
        percent: tier.discountPercent,
        label: tier.label
      };
    }
  }
  return { percent: 0, label: 'Standard Rate' };
}

async function calculatePrice({
  product,
  startDate,
  endDate,
  quantity = 1,
  customerSegment = 'Standard',
  selectedAccessories = [],
  promoCode = null
}) {
  if (!product || typeof product !== 'object') {
    throw new Error('Product is required to calculate rental pricing');
  }
  const durationDays = calculateDurationInDays(startDate, endDate);
  const durationHours = calculateDurationInHours(startDate, endDate);
  const qty = Math.max(1, Number(quantity) || 1);

  const singleBaseRental = calculateBaseRental(product, durationDays, durationHours);
  const grossRental = singleBaseRental * qty;

  let accessoriesTotal = 0;
  const accessoryItems = [];
  if (selectedAccessories && Array.isArray(selectedAccessories)) {
    for (const acc of selectedAccessories) {
      const dailyPrice = Number(acc.dailyPrice) || 0;
      const lineCost = dailyPrice * durationDays * qty;
      accessoriesTotal += lineCost;
      accessoryItems.push({
        id: acc.id,
        name: acc.name,
        dailyPrice,
        total: lineCost
      });
    }
  }

  const subtotalBeforeDiscounts = grossRental + accessoriesTotal;

  const durationTier = getDurationTierDiscount(durationDays);
  const durationDiscountAmount = Math.round((grossRental * durationTier.percent) / 100);
  const rentalAfterDuration = Math.max(0, grossRental - durationDiscountAmount);

  let segmentPercent = SEGMENT_DISCOUNTS[customerSegment] || 0;

  try {
    if (Pricelist.db && Pricelist.db.readyState === 1) {
      const activePricelist = await Pricelist.findOne({
        isActive: true,
        segment: { $in: [customerSegment, 'ALL'] },
        validFrom: { $lte: new Date() },
        validTo: { $gte: new Date() }
      }).sort({ discountPercent: -1 });

      if (activePricelist && activePricelist.discountPercent > segmentPercent) {
        segmentPercent = activePricelist.discountPercent;
      }
    }
  } catch (err) {
    logger.warn('Could not query dynamic pricelist:', err.message);
  }

  const segmentDiscountAmount = Math.round((rentalAfterDuration * segmentPercent) / 100);
  const rentalAfterSegment = Math.max(0, rentalAfterDuration - segmentDiscountAmount);

  let ruleDiscountAmount = 0;
  let matchedRuleName = null;

  try {
    if (DiscountRule.db && DiscountRule.db.readyState === 1) {
      const rules = await DiscountRule.find({
        isActive: true,
        targetSegment: { $in: [customerSegment, 'ALL'] },
        minDurationDays: { $lte: durationDays },
        startDate: { $lte: new Date() },
        endDate: { $gte: new Date() }
      });

      for (const rule of rules) {
        if (rule.targetCategory !== 'ALL' && rule.targetCategory !== product.category) {
          continue;
        }

        let discountVal = 0;
        if (rule.type === 'PERCENTAGE') {
          discountVal = Math.round((rentalAfterSegment * rule.value) / 100);
        } else if (rule.type === 'FIXED') {
          discountVal = Math.min(rule.value, rentalAfterSegment);
        }

        if (discountVal > ruleDiscountAmount) {
          ruleDiscountAmount = discountVal;
          matchedRuleName = rule.name;
        }
      }
    }
  } catch (err) {
    logger.warn('Could not query discount rules:', err.message);
  }

  const totalDiscounts = durationDiscountAmount + segmentDiscountAmount + ruleDiscountAmount;
  const maxAllowedDiscount = Math.round(subtotalBeforeDiscounts * 0.40);
  const cappedDiscounts = Math.min(totalDiscounts, maxAllowedDiscount);

  const netRentalFee = Math.max(0, subtotalBeforeDiscounts - cappedDiscounts);

  let securityDepositPerUnit = Number(product.securityDeposit) || 0;
  if (customerSegment === 'Corporate') {
    securityDepositPerUnit = 0;
  }
  const totalSecurityDeposit = securityDepositPerUnit * qty;

  const totalPayable = netRentalFee + totalSecurityDeposit;

  return {
    productId: product._id || product.id,
    productName: product.name,
    quantity: qty,
    durationDays,
    durationHours,
    dailyRate: Number(product.dailyRate) || 0,
    grossRental,
    accessoriesTotal,
    subtotal: subtotalBeforeDiscounts,
    durationTier: {
      percent: durationTier.percent,
      label: durationTier.label,
      discount: durationDiscountAmount
    },
    segment: {
      name: customerSegment,
      percent: segmentPercent,
      discount: segmentDiscountAmount
    },
    promotionalRule: matchedRuleName ? {
      name: matchedRuleName,
      discount: ruleDiscountAmount
    } : null,
    totalDiscounts: cappedDiscounts,
    netRentalFee,
    securityDeposit: totalSecurityDeposit,
    totalPayable,
    options: {
      fullUpfront: totalPayable,
      depositEscrowNow: totalSecurityDeposit,
      balanceDueAtPickup: netRentalFee
    }
  };
}

module.exports = {
  calculatePrice,
  calculateBaseRental,
  getDurationTierDiscount,
  DEFAULT_DURATION_TIERS,
  SEGMENT_DISCOUNTS
};
