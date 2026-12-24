const fs = require('fs');
const path = require('path');
const { SEED_PRODUCTS } = require('../seed/seedData');

const STATE_FILE = path.resolve(__dirname, '../data/runtime_state.json');
const ACTIVE_HOLD_STATUSES = new Set(['PENDING_PAYMENT', 'RESERVED', 'PICKUP_SCHEDULED', 'WITH_CUSTOMER', 'RETURN_DUE', 'OVERDUE']);
const MAX_PERSISTED_ORDERS = 500;

const liveOrders = [];
const unitStatusOverrides = new Map();
const unitMaintenanceOverrides = new Map();
const customProducts = [];
const productOverrides = new Map();

function _loadState() {
  try {
    if (!fs.existsSync(STATE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    if (Array.isArray(raw.liveOrders)) {
      liveOrders.push(...raw.liveOrders.slice(0, MAX_PERSISTED_ORDERS));
    }
    if (raw.unitStatusOverrides && typeof raw.unitStatusOverrides === 'object') {
      for (const [k, v] of Object.entries(raw.unitStatusOverrides)) {
        if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') unitStatusOverrides.set(k, String(v));
      }
    }
    if (raw.unitMaintenanceOverrides && typeof raw.unitMaintenanceOverrides === 'object') {
      for (const [k, v] of Object.entries(raw.unitMaintenanceOverrides)) {
        if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') unitMaintenanceOverrides.set(k, String(v));
      }
    }
    if (Array.isArray(raw.customProducts)) {
      customProducts.push(...raw.customProducts.slice(0, 200));
    }
    if (raw.productOverrides && typeof raw.productOverrides === 'object') {
      for (const [k, v] of Object.entries(raw.productOverrides)) {
        if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype' && v && typeof v === 'object') {
          productOverrides.set(k, v);
        }
      }
    }
  } catch (_) {}
}

function _persistState() {
  try {
    while (liveOrders.length > MAX_PERSISTED_ORDERS) {
      const doneIdx = [...liveOrders].reverse().findIndex(o => o.status === 'CANCELLED' || o.status === 'RETURNED');
      if (doneIdx >= 0) liveOrders.splice(liveOrders.length - 1 - doneIdx, 1);
      else liveOrders.pop();
    }
    const payload = JSON.stringify({
      liveOrders,
      unitStatusOverrides: Object.fromEntries(unitStatusOverrides),
      unitMaintenanceOverrides: Object.fromEntries(unitMaintenanceOverrides),
      customProducts,
      productOverrides: Object.fromEntries(productOverrides)
    }, null, 2);
    const tmpFile = `${STATE_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, payload, 'utf8');
    fs.renameSync(tmpFile, STATE_FILE);
  } catch (_) {}
}

_loadState();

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
  _persistState();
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
  _persistState();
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

function _safeIso(v, fallback) {
  if (!v) return fallback;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? fallback : d.toISOString();
}

function _matchItemToProduct(item, prod) {
  if (!item || !prod) return false;
  const itemPid = String(item.productId || '').trim();
  const itemName = String(item.productName || item.name || '').trim().toLowerCase();
  const pId = String(prod.id || '').trim();
  const pMongoId = String(prod._id || '').trim();
  const pSku = String(prod.sku || '').trim().toUpperCase();
  const pName = String(prod.name || '').trim().toLowerCase();
  return (
    (itemPid && (itemPid === pId || (pMongoId && itemPid === pMongoId) || (pSku && itemPid.toUpperCase() === pSku))) ||
    (itemName && pName && itemName === pName)
  );
}

function getActiveHoldCountsForProduct(prod) {
  let pending = 0;
  let reserved = 0;
  let withCustomer = 0;
  liveOrders.forEach((o) => {
    const st = String(o.status || o.operationalStage || '').toUpperCase();
    if (!ACTIVE_HOLD_STATUSES.has(st)) return;
    (o.items || []).forEach((it) => {
      if (!_matchItemToProduct(it, prod)) return;
      const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
      if (st === 'PENDING_PAYMENT') pending += qty;
      else if (st === 'WITH_CUSTOMER' || st === 'RETURN_DUE' || st === 'OVERDUE') withCustomer += qty;
      else reserved += qty;
    });
  });
  return { pending, reserved, withCustomer, totalHeld: pending + reserved + withCustomer };
}

function _findHoldByQuotationNumber(qNum) {
  const key = String(qNum || '').trim().toUpperCase();
  if (!key) return null;
  return liveOrders.find((o) =>
    String(o.quotationNumber || '').trim().toUpperCase() === key &&
    (o.status === 'PENDING_PAYMENT' || o.status === 'RESERVED')
  ) || null;
}

function recordPendingHold({
  quotationNumber,
  userId = null,
  customerDetails = {},
  items = [],
  startDate,
  endDate,
  durationDays = 3,
  pricing = {},
  paymentOption = 'FULL_UPFRONT',
  gatewayOrderId = null
}) {
  const qNum = String(quotationNumber || `HLD-${Date.now().toString(36).toUpperCase()}`).trim().toUpperCase();
  const nowIso = new Date().toISOString();
  const safeStart = _safeIso(startDate, nowIso);
  const safeEnd = _safeIso(endDate, new Date(Date.now() + 3 * 86400000).toISOString());
  const bufferEndDate = new Date(new Date(safeEnd).getTime() + 4 * 3600000).toISOString();
  const normalizedItems = (Array.isArray(items) && items.length > 0 ? items : [{ productId: '1', productName: 'Rental Equipment', quantity: 1 }]).map((it) => ({
    productId: String(it.productId || '1').slice(0, 64),
    productName: String(it.productName || it.name || 'Equipment Asset').slice(0, 160),
    unitId: String(it.unitId || `HOLD-${qNum.replace(/[^A-Z0-9]/g, '').slice(-6)}`).slice(0, 64),
    serialNumber: String(it.serialNumber || 'PENDING-ASSIGN').slice(0, 64),
    quantity: Math.min(50, Math.max(1, parseInt(it.quantity, 10) || 1))
  }));
  const primaryItem = normalizedItems[0];
  const existing = _findHoldByQuotationNumber(qNum);
  const custEmail = String(customerDetails.email || 'pending@rentique.in').trim().toLowerCase().slice(0, 120);
  const custName = String(customerDetails.name || 'Prospective Buyer').trim().slice(0, 120);
  const custPhone = String(customerDetails.phone || '').trim().slice(0, 30);
  const totalAmount = Math.max(0, Number(pricing.totalAmount ?? pricing.totalPayable ?? 0) || 0);
  const securityDeposit = Math.max(0, Number(pricing.securityDeposit ?? 0) || 0);
  const subtotal = Math.max(0, Number(pricing.subtotal ?? 0) || 0);
  const discounts = Math.max(0, Number(pricing.discounts ?? 0) || 0);

  if (existing) {
    if (existing.status === 'PENDING_PAYMENT') {
      existing.customerDetails = { name: custName, email: custEmail, phone: custPhone };
      existing.customerName = custName;
      existing.customerEmail = custEmail;
      if (userId) existing.userId = String(userId);
      if (gatewayOrderId) existing.gatewayOrderId = gatewayOrderId;
      existing.items = normalizedItems;
      existing.productName = primaryItem.productName;
      existing.quantity = normalizedItems.reduce((s, i) => s + i.quantity, 0);
      existing.startDate = safeStart;
      existing.endDate = safeEnd;
      existing.bufferEndDate = bufferEndDate;
      existing.durationDays = Math.max(1, parseInt(durationDays, 10) || existing.durationDays || 3);
      existing.pricing = { ...existing.pricing, subtotal, discounts, securityDeposit, totalAmount, balanceDue: Math.max(0, totalAmount - Number(existing.amountPaid || 0)) };
      existing.totalAmount = totalAmount;
      existing.securityDeposit = securityDeposit;
      existing.balancePending = existing.pricing.balanceDue;
      existing.paymentOption = paymentOption || existing.paymentOption;
      existing.updatedAt = nowIso;
      _persistState();
    }
    return existing;
  }

  const holdId = `HLD-${qNum.replace(/^(QTE|QT|HLD)-?/i, '') || Date.now().toString(36).toUpperCase()}`;
  const record = {
    _id: holdId,
    id: holdId,
    orderNumber: holdId,
    quotationNumber: qNum,
    userId: userId ? String(userId) : null,
    status: 'PENDING_PAYMENT',
    operationalStage: 'PENDING_PAYMENT',
    customerDetails: { name: custName, email: custEmail, phone: custPhone },
    customerName: custName,
    customerEmail: custEmail,
    items: normalizedItems,
    productName: primaryItem.productName,
    quantity: normalizedItems.reduce((s, i) => s + i.quantity, 0),
    startDate: safeStart,
    endDate: safeEnd,
    bufferEndDate,
    durationDays: Math.max(1, parseInt(durationDays, 10) || 3),
    pricing: {
      subtotal,
      discounts,
      securityDeposit,
      totalAmount,
      amountPaid: 0,
      balanceDue: totalAmount,
      lateFeeAccrued: 0,
      damageDeduction: 0,
      depositRefunded: 0
    },
    totalAmount,
    amountPaid: 0,
    balancePending: totalAmount,
    securityDeposit,
    paymentOption: paymentOption || 'FULL_UPFRONT',
    invoiceStatus: 'AWAITING_PAYMENT',
    paymentGateway: 'YouPI-PG Direct UPI',
    paymentReference: 'PENDING',
    gatewayOrderId: gatewayOrderId || '',
    pickupDocumentId: 'DOC-HLD-' + holdId.replace('HLD-', ''),
    createdAt: nowIso,
    updatedAt: nowIso
  };
  liveOrders.unshift(record);
  _persistState();
  return record;
}

function recordConfirmedOrder({
  orderNumber,
  quotation,
  quotationNumber,
  userId = null,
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
  const startDate = _safeIso(quotation?.startDate, nowIso);
  const endFallback = new Date(Date.now() + 3 * 86400000).toISOString();
  const endDate = _safeIso(quotation?.endDate, endFallback);
  const bufferEndDate = new Date(new Date(endDate).getTime() + 4 * 3600000).toISOString();
  const qNum = String(quotationNumber || quotation?.quotationNumber || '').trim().toUpperCase();

  (items || []).forEach((it) => {
    if (it.unitId) {
      unitStatusOverrides.set(String(it.unitId).toUpperCase(), 'RESERVED');
    }
  });

  const normalizedItems = (items || []).map((it) => ({
    productId: String(it.productId || '1'),
    productName: it.productName || primaryItem.productName || 'Equipment Asset',
    unitId: it.unitId || 'UNIT-FX3-U1',
    serialNumber: it.serialNumber || 'SN-FX3-101',
    quantity: Math.min(50, Math.max(1, parseInt(it.quantity, 10) || 1))
  }));

  const existingHold = qNum ? _findHoldByQuotationNumber(qNum) : null;
  if (existingHold && existingHold.status === 'PENDING_PAYMENT') {
    Object.assign(existingHold, {
      _id: orderNumber,
      id: orderNumber,
      orderNumber,
      quotationNumber: qNum,
      userId: userId ? String(userId) : existingHold.userId,
      status: 'RESERVED',
      operationalStage: 'RESERVED',
      customerDetails: {
        name: customerDetails?.name || existingHold.customerName || 'Renter',
        email: (customerDetails?.email || existingHold.customerEmail || 'customer@rentflow.io').toLowerCase(),
        phone: customerDetails?.phone || existingHold.customerDetails?.phone || ''
      },
      customerName: customerDetails?.name || existingHold.customerName || 'Renter',
      customerEmail: (customerDetails?.email || existingHold.customerEmail || 'customer@rentflow.io').toLowerCase(),
      items: normalizedItems,
      productName: primaryItem.productName || existingHold.productName || 'Equipment Asset',
      quantity: normalizedItems.reduce((s, i) => s + i.quantity, 0) || 1,
      startDate,
      endDate,
      bufferEndDate,
      durationDays: quotation?.durationDays || existingHold.durationDays || 3,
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
      updatedAt: nowIso
    });
    _persistState();
    return existingHold;
  }

  const record = {
    _id: orderNumber,
    id: orderNumber,
    orderNumber,
    quotationNumber: qNum || undefined,
    userId: userId ? String(userId) : null,
    status: 'RESERVED',
    operationalStage: 'RESERVED',
    customerDetails: {
      name: customerDetails?.name || 'Renter',
      email: (customerDetails?.email || 'customer@rentflow.io').toLowerCase(),
      phone: customerDetails?.phone || ''
    },
    customerName: customerDetails?.name || 'Renter',
    customerEmail: (customerDetails?.email || 'customer@rentflow.io').toLowerCase(),
    items: normalizedItems,
    productName: primaryItem.productName || 'Equipment Asset',
    quantity: normalizedItems.reduce((s, i) => s + i.quantity, 0) || 1,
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
  _persistState();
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
  ord.updatedAt = new Date().toISOString();
  _persistState();
  return ord;
}

function releaseHold(id) {
  const ord = findOrderByIdOrNumber(id);
  if (!ord) return null;
  ord.status = 'CANCELLED';
  ord.operationalStage = 'CANCELLED';
  ord.updatedAt = new Date().toISOString();
  (ord.items || []).forEach((it) => {
    if (it.unitId) unitStatusOverrides.set(String(it.unitId).toUpperCase(), 'AVAILABLE');
  });
  _persistState();
  return ord;
}

function setUnitStatus(unitId, status, maintenanceStatus) {
  if (!unitId) return null;
  const upperId = String(unitId).toUpperCase();
  if (status) unitStatusOverrides.set(upperId, status);
  if (maintenanceStatus) unitMaintenanceOverrides.set(upperId, maintenanceStatus);
  _persistState();
  return {
    unitId,
    status: unitStatusOverrides.get(upperId) || status || 'AVAILABLE',
    maintenanceStatus: unitMaintenanceOverrides.get(upperId) || maintenanceStatus || 'Certified'
  };
}

module.exports = {
  recordPendingHold,
  recordConfirmedOrder,
  releaseHold,
  getActiveHoldCountsForProduct,
  getOrders,
  findOrderByIdOrNumber,
  updateOrderStage,
  setUnitStatus,
  buildDefaultSeedUnits,
  getAllCatalogProducts,
  addCustomProduct,
  updateCatalogProduct
};
