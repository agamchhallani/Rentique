const fs = require('fs');
const path = require('path');
const { SEED_PRODUCTS } = require('../seed/seedData');

const liveOrders = [];
const unitStatusOverrides = new Map();
const unitMaintenanceOverrides = new Map();
const customProducts = [];
const productOverrides = new Map();

function loadMoreDataCatalog() {
  try {
    const p = path.resolve(__dirname, '../data/more_data.json');
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (Array.isArray(parsed.catalog)) return parsed.catalog;
    }
  } catch (_) {}
  return [];
}

function getAllCatalogProducts() {
  const byId = new Map();
  const byName = new Map();

  loadMoreDataCatalog().forEach((item) => {
    const id = String(item.id || '').trim();
    if (!id) return;
    const normalized = {
      ...item,
      id,
      _id: id,
      sku: item.sku || id,
      description: item.description || item.shortDesc || 'Verified Rentique fleet equipment.',
      price: item.dailyRate || 0
    };
    byId.set(id, normalized);
    if (normalized.name) byName.set(normalized.name.toLowerCase(), id);
  });

  const seedList = Array.isArray(SEED_PRODUCTS) ? SEED_PRODUCTS : [];
  seedList.forEach((p, idx) => {
    const nameKey = String(p.name || '').toLowerCase();
    const matchedId = byName.get(nameKey);
    const id = matchedId || String(p.id || p.sku || `seed-${idx + 1}`);
    const existing = byId.get(id) || {};
    byId.set(id, { ...existing, ...p, id, _id: p._id || id });
    if (nameKey) byName.set(nameKey, id);
  });

  const baseList = Array.from(byId.values()).map((p) => {
    const over = productOverrides.get(String(p.id)) || (p.sku && productOverrides.get(String(p.sku))) || {};
    return { ...p, ...over };
  });

  const customList = customProducts.map((c) => ({ ...c, ...(productOverrides.get(String(c.id)) || {}) }));
  return [...customList, ...baseList];
}

function _finiteNonNeg(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function addCustomProduct(payload = {}) {
  const id = String(payload.id || `PROD-${Date.now().toString(36).toUpperCase()}`);
  const sku = String(payload.sku || id).toUpperCase();
  const stockCount = Math.min(10000, Math.max(1, Math.round(_finiteNonNeg(payload.stockCount ?? payload.stock, 1) || 1)));
  const dailyRate = _finiteNonNeg(payload.dailyRate ?? payload.price, 1000);
  const rawImg = String(payload.imageUrl || '').trim();
  const safeImg = /^(https?:\/\/|\/images\/|images\/)/i.test(rawImg)
    ? rawImg
    : 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80';
  const prod = {
    id,
    _id: id,
    sku,
    name: String(payload.name || 'New Rental Asset').trim(),
    category: String(payload.category || 'Electronics').trim(),
    stockCount,
    availableUnits: stockCount,
    dailyRate,
    price: dailyRate,
    hourlyRate: _finiteNonNeg(payload.hourlyRate, Math.round(dailyRate / 6)) || Math.round(dailyRate / 6),
    weeklyRate: _finiteNonNeg(payload.weeklyRate, Math.round(dailyRate * 5.5)) || Math.round(dailyRate * 5.5),
    securityDeposit: _finiteNonNeg(payload.securityDeposit, 2000),
    maintenanceBufferHours: _finiteNonNeg(payload.maintenanceBufferHours, 4),
    isRentable: payload.isRentable !== false && payload.isRentable !== 'false',
    description: String(payload.description || 'Verified luxury rental asset.').trim(),
    imageUrl: safeImg,
    createdAt: new Date().toISOString()
  };
  customProducts.unshift(prod);
  return prod;
}

function updateCatalogProduct(id, updates = {}) {
  const key = String(id || '').trim();
  if (!key || key === '__proto__' || key === 'constructor' || key === 'prototype') return null;
  const prev = productOverrides.get(key) || {};
  const next = { ...prev };
  if (updates.name !== undefined) next.name = String(updates.name).trim();
  if (updates.category !== undefined) next.category = String(updates.category).trim();
  if (updates.stockCount !== undefined) next.stockCount = Math.min(10000, Math.max(1, Math.round(_finiteNonNeg(updates.stockCount, 1) || 1)));
  if (updates.dailyRate !== undefined) {
    const r = _finiteNonNeg(updates.dailyRate, prev.dailyRate ?? 0);
    next.dailyRate = r;
    next.price = r;
  }
  if (updates.maintenanceBufferHours !== undefined) next.maintenanceBufferHours = _finiteNonNeg(updates.maintenanceBufferHours, 4);
  if (updates.securityDeposit !== undefined) next.securityDeposit = _finiteNonNeg(updates.securityDeposit, 0);
  if (updates.description !== undefined) next.description = String(updates.description).trim();
  if (updates.isRentable !== undefined) next.isRentable = updates.isRentable !== false && updates.isRentable !== 'false';
  productOverrides.set(key, next);
  return getAllCatalogProducts().find(p => String(p.id) === key || String(p.sku) === key || String(p._id) === key) || { id: key, ...next };
}

function buildDefaultSeedUnits() {
  const units = [];
  getAllCatalogProducts().forEach((p, idx) => {
    const baseId = String(p.id || idx + 1);
    const total = Number(p.stockCount || 3);
    const prefix = p.sku ? p.sku.split('-').slice(0, 2).join('-') : `UNIT-${baseId}`;
    for (let u = 1; u <= Math.min(total, 6); u++) {
      const unitId = `${prefix}-U${u}`;
      const upperId = unitId.toUpperCase();
      units.push({
        unitId,
        serialNumber: `SN-${prefix}-${100 + u}`,
        productId: baseId,
        productName: p.name,
        category: p.category,
        dailyRate: Number(p.dailyRate || 3500),
        status: unitStatusOverrides.get(upperId) || unitStatusOverrides.get(unitId) || 'AVAILABLE',
        maintenanceStatus: unitMaintenanceOverrides.get(upperId) || 'Passed Inspection & Ready',
        conditionGrade: 'MINT',
        location: 'Depot Central Bay 1'
      });
    }
  });
  return units;
}

function recordConfirmedOrder({
  orderNumber,
  quotation,
  paymentOption,
  gatewayOrderId,
  gatewayPaymentId,
  customerDetails,
  items,
  pricing,
  contractSignatureDataUrl
}) {
  const nowIso = new Date().toISOString();
  const primaryItem = (items && items[0]) || {};
  const safeIso = (v, fallback) => {
    if (!v) return fallback;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? fallback : d.toISOString();
  };
  const startDate = safeIso(quotation?.startDate, nowIso);
  const endFallback = new Date(Date.now() + 3 * 86400000).toISOString();
  const endDate = safeIso(quotation?.endDate, endFallback);
  const bufferEndDate = new Date(new Date(endDate).getTime() + 4 * 3600000).toISOString();

  (items || []).forEach((it) => {
    if (it.unitId) {
      unitStatusOverrides.set(String(it.unitId), 'RESERVED');
    }
  });

  const record = {
    _id: orderNumber,
    id: orderNumber,
    orderNumber,
    status: 'RESERVED',
    operationalStage: 'RESERVED',
    customerDetails: {
      name: customerDetails?.name || 'Renter',
      email: (customerDetails?.email || 'customer@rentflow.io').toLowerCase(),
      phone: customerDetails?.phone || ''
    },
    customerName: customerDetails?.name || 'Renter',
    customerEmail: (customerDetails?.email || 'customer@rentflow.io').toLowerCase(),
    items: (items || []).map((it) => ({
      productId: String(it.productId || '1'),
      productName: it.productName || primaryItem.productName || 'Equipment Asset',
      unitId: it.unitId || 'UNIT-FX3-U1',
      serialNumber: it.serialNumber || 'SN-FX3-101',
      quantity: it.quantity || 1
    })),
    productName: primaryItem.productName || 'Equipment Asset',
    quantity: (items || []).reduce((s, i) => s + (i.quantity || 1), 0) || 1,
    startDate,
    endDate,
    bufferEndDate,
    durationDays: quotation?.durationDays || 3,
    pricing: {
      subtotal: Number(pricing?.subtotal || 0),
      discounts: Number(pricing?.discounts || 0),
      securityDeposit: Number(pricing?.securityDeposit || 0),
      totalAmount: Number(pricing?.totalAmount || 0),
      amountPaid: Number(pricing?.amountPaid || 0),
      balanceDue: Number(pricing?.balanceDue || 0),
      lateFeeAccrued: 0,
      damageDeduction: 0,
      depositRefunded: 0
    },
    totalAmount: Number(pricing?.totalAmount || 0),
    amountPaid: Number(pricing?.amountPaid || 0),
    balancePending: Number(pricing?.balanceDue || 0),
    securityDeposit: Number(pricing?.securityDeposit || 0),
    paymentOption: paymentOption || 'FULL_UPFRONT',
    invoiceStatus: Number(pricing?.balanceDue || 0) > 0 ? 'PARTIAL_DEPOSIT' : 'PAID_FULL',
    paymentGateway: 'YouPI-PG Direct UPI',
    paymentReference: gatewayPaymentId,
    gatewayOrderId,
    pickupDocumentId: 'DOC-PK-' + orderNumber.replace('ORD-', ''),
    contractSignatureDataUrl: contractSignatureDataUrl || '',
    contractSignedAt: nowIso,
    createdAt: nowIso
  };

  liveOrders.unshift(record);
  return record;
}

function getOrders() {
  return liveOrders;
}

function findOrderByIdOrNumber(id) {
  const key = String(id || '').toUpperCase();
  return liveOrders.find((o) => String(o.id).toUpperCase() === key || String(o.orderNumber).toUpperCase() === key || String(o._id).toUpperCase() === key) || null;
}

function updateOrderStage(id, updates = {}) {
  const ord = findOrderByIdOrNumber(id);
  if (!ord) return null;
  Object.assign(ord, updates);
  if (updates.status) ord.operationalStage = updates.status;
  return ord;
}

function setUnitStatus(unitId, status, maintenanceStatus) {
  if (!unitId) return null;
  const upperId = String(unitId).toUpperCase();
  if (status) unitStatusOverrides.set(upperId, status);
  if (maintenanceStatus) unitMaintenanceOverrides.set(upperId, maintenanceStatus);
  return {
    unitId,
    status: unitStatusOverrides.get(upperId) || status || 'AVAILABLE',
    maintenanceStatus: unitMaintenanceOverrides.get(upperId) || maintenanceStatus || 'Certified'
  };
}

module.exports = {
  recordConfirmedOrder,
  getOrders,
  findOrderByIdOrNumber,
  updateOrderStage,
  setUnitStatus,
  buildDefaultSeedUnits,
  getAllCatalogProducts,
  addCustomProduct,
  updateCatalogProduct
};
