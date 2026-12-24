const Product = require('../models/Product');
const InventoryUnit = require('../models/InventoryUnit');
const Order = require('../models/Order');
const { checkAvailability, getProductTimeline } = require('../services/availabilityService');
const { SEED_PRODUCTS } = require('../seed/seedData');
const orderStore = require('../services/orderStore');
const logger = require('../utils/logger');

async function getCategories(req, res, next) {
  try {
    let categories = [];

    if (Product.db && Product.db.readyState === 1) {
      categories = await Product.aggregate([
        { $match: { isRentable: true } },
        {
          $group: {
            _id: '$category',
            count: { $sum: 1 },
            minPrice: { $min: '$dailyRate' },
            sampleImage: { $first: '$imageUrl' }
          }
        },
        {
          $project: {
            name: '$_id',
            count: 1,
            minPrice: 1,
            sampleImage: 1,
            _id: 0
          }
        },
        { $sort: { name: 1 } }
      ]);
    }

    if (!categories || categories.length === 0) {
      const catMap = new Map();
      (SEED_PRODUCTS || []).forEach(p => {
        const cat = p.category || 'General';
        if (!catMap.has(cat)) {
          catMap.set(cat, { name: cat, count: 0, minPrice: p.dailyRate || 1000, sampleImage: p.imageUrl });
        }
        const c = catMap.get(cat);
        c.count += 1;
        if (p.dailyRate && p.dailyRate < c.minPrice) c.minPrice = p.dailyRate;
      });

      categories = Array.from(catMap.values());
      if (categories.length === 0) {
        categories = [
          { id: 'cinema', name: 'Cinema & Video', icon: '🎥', count: 4, minPrice: 3500 },
          { id: 'glamping', name: 'Glamping & Outdoors', icon: '⛺', count: 3, minPrice: 2200 },
          { id: 'audio', name: 'Audio & Acoustics', icon: '🔊', count: 3, minPrice: 4200 },
          { id: 'lighting', name: 'Party & Lighting', icon: '💡', count: 3, minPrice: 3200 },
          { id: 'watercraft', name: 'Watercraft & Adventure', icon: '🛶', count: 2, minPrice: 5200 }
        ];
      }
    }

    res.json({
      success: true,
      categories
    });
  } catch (error) {
    next(error);
  }
}

function _escapeRegex(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getProducts(req, res, next) {
  try {
    const { category: rawCategory, search: rawSearch, minPrice, maxPrice, sort, format, page = 1, limit = 50 } = req.query;
    const category = typeof rawCategory === 'string' ? rawCategory.trim() : '';
    const search = typeof rawSearch === 'string' ? rawSearch.trim() : '';
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(200, parseInt(limit, 10) || 50));
    const minP = minPrice !== undefined && minPrice !== '' && Number.isFinite(Number(minPrice)) ? Number(minPrice) : null;
    const maxP = maxPrice !== undefined && maxPrice !== '' && Number.isFinite(Number(maxPrice)) ? Number(maxPrice) : null;

    const query = { isRentable: true };

    if (category && category !== 'All' && category !== 'all' && category !== 'ALL') {
      query.category = new RegExp(`^${_escapeRegex(String(category).trim())}$`, 'i');
    }

    if (search && search.trim()) {
      const rawTerms = search.trim().split(/[\s,+/&|#\-_]+/).filter(Boolean);
      if (rawTerms.length > 0) {
        query.$and = rawTerms.map(t => {
          const safeTerm = _escapeRegex(t);
          return {
            $or: [
              { name: { $regex: safeTerm, $options: 'i' } },
              { description: { $regex: safeTerm, $options: 'i' } },
              { sku: { $regex: safeTerm, $options: 'i' } },
              { tags: { $regex: safeTerm, $options: 'i' } },
              { category: { $regex: safeTerm, $options: 'i' } }
            ]
          };
        });
      }
    }

    if (minP !== null || maxP !== null) {
      query.dailyRate = {};
      if (minP !== null) query.dailyRate.$gte = minP;
      if (maxP !== null) query.dailyRate.$lte = maxP;
    }

    let sortObj = { createdAt: -1 };
    if (sort === 'price_asc') sortObj = { dailyRate: 1 };
    if (sort === 'price_desc') sortObj = { dailyRate: -1 };
    if (sort === 'name') sortObj = { name: 1 };

    let products = [];
    let total = 0;

    if (Product.db && Product.db.readyState === 1) {
      total = await Product.countDocuments(query);
      products = await Product.find(query)
        .sort(sortObj)
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean();

      for (const prod of products) {
        const availableUnitsRaw = await InventoryUnit.countDocuments({
          productId: prod._id,
          status: 'AVAILABLE'
        });
        const maintenanceUnits = await InventoryUnit.countDocuments({
          productId: prod._id,
          status: 'MAINTENANCE'
        });
        const holds = orderStore.getActiveHoldCountsForProduct(prod);
        const holdOverlay = holds.pending;

        prod.id = String(prod._id);
        prod.availableUnits = Math.max(0, availableUnitsRaw - holdOverlay);
        prod.pendingUnits = holds.pending;
        prod.reservedUnits = holds.reserved + holds.pending;
        prod.maintenanceUnits = maintenanceUnits;
        prod.price = prod.dailyRate;
        prod.stock = prod.stockCount;
      }
    }

    if (!products || products.length === 0) {

      let filtered = orderStore.getAllCatalogProducts().map((p, idx) => {
        const totalStock = Number(p.stockCount ?? 4);
        const holds = orderStore.getActiveHoldCountsForProduct(p);
        const avail = Math.max(0, totalStock - holds.totalHeld - Number(p.maintenanceUnits || 0));
        return {
          ...p,
          _id: p._id || ('seed_prod_' + (idx + 1)),
          id: p.id || p.sku || ('PROD-' + (idx + 1)),
          availableUnits: avail,
          pendingUnits: holds.pending,
          reservedUnits: holds.reserved + holds.pending,
          maintenanceUnits: p.maintenanceUnits ?? 0,
          price: p.dailyRate || 3500,
          stock: totalStock
        };
      });

      if (category && category !== 'All' && category !== 'all' && category !== 'ALL') {
        filtered = filtered.filter(p => p.category && p.category.toLowerCase() === category.toLowerCase());
      }

      if (search && search.trim()) {
        const tokens = search.trim().toLowerCase().split(/[\s,+/&|#\-_]+/).filter(Boolean);
        filtered = filtered.filter(p => {
          const tagsStr = Array.isArray(p.tags) ? p.tags.join(' ') : String(p.tags || '');
          const corpus = `${p.name || ''} ${p.description || ''} ${p.sku || ''} ${tagsStr} ${p.category || ''}`.toLowerCase();
          return tokens.every(t => corpus.includes(t)) || corpus.includes(search.trim().toLowerCase());
        });
      }

      if (minP !== null) {
        filtered = filtered.filter(p => (Number(p.dailyRate) || 0) >= minP);
      }
      if (maxP !== null) {
        filtered = filtered.filter(p => (Number(p.dailyRate) || 0) <= maxP);
      }

      total = filtered.length;
      products = filtered;
    }

    if (format === 'object') {
      return res.json({
        success: true,
        total,
        page: pageNum,
        products
      });
    }

    res.json(products);
  } catch (error) {
    next(error);
  }
}

async function getProductById(req, res, next) {
  try {
    const { id } = req.params;

    let product = null;
    if (Product.db && Product.db.readyState === 1) {
      if (id.match(/^[0-9a-fA-F]{24}$/)) {
        product = await Product.findById(id).lean();
      } else {
        product = await Product.findOne({ sku: id.toUpperCase() }).lean();
      }
    }

    if (!product) {
      const foundSeed = orderStore.getAllCatalogProducts().find(p =>
        String(p.id) === String(id) ||
        p.sku?.toUpperCase() === id.toUpperCase() ||
        p.name?.toLowerCase() === id.toLowerCase() ||
        (p.sku && id.includes(p.sku)) ||
        (id === '1' && p.sku === 'CAM-FX3-001')
      );

      if (foundSeed) {
        const totalStock = Number(foundSeed.stockCount || 4);
        const holds = orderStore.getActiveHoldCountsForProduct(foundSeed);
        const avail = Math.max(0, totalStock - holds.totalHeld);
        product = {
          ...foundSeed,
          _id: 'seed_' + foundSeed.sku,
          id: foundSeed.sku,
          units: [
            { unitId: `${foundSeed.sku}-U1`, status: holds.totalHeld > 0 ? 'RESERVED' : 'AVAILABLE', serialNumber: 'SN-001' },
            { unitId: `${foundSeed.sku}-U2`, status: holds.totalHeld > 1 ? 'RESERVED' : 'AVAILABLE', serialNumber: 'SN-002' }
          ],
          availableUnits: avail,
          pendingUnits: holds.pending,
          reservedUnits: holds.reserved + holds.pending,
          maintenanceUnits: 0,
          price: foundSeed.dailyRate,
          stock: totalStock
        };
      }
    }

    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'PRODUCT_NOT_FOUND',
        message: `Product not found with identifier: ${id}`
      });
    }

    if (!product.units && Product.db && Product.db.readyState === 1) {
      const units = await InventoryUnit.find({ productId: product._id }).lean();
      const holds = orderStore.getActiveHoldCountsForProduct(product);
      product.units = units;
      product.availableUnits = Math.max(0, units.filter(u => u.status === 'AVAILABLE').length - holds.pending);
      product.pendingUnits = holds.pending;
      product.reservedUnits = units.filter(u => u.status === 'RESERVED').length + holds.pending;
      product.maintenanceUnits = units.filter(u => u.status === 'MAINTENANCE').length;
    }

    product.id = String(product._id || product.id || product.sku);
    product.price = product.dailyRate || product.price;
    product.stock = product.stockCount || product.stock;

    res.json({
      ...product,
      product,
      success: true
    });
  } catch (error) {
    next(error);
  }
}

async function checkProductAvailability(req, res, next) {
  try {
    const { id } = req.params;
    const { startDate, endDate, quantity = 1 } = req.query;
    const qtyNum = Number(quantity);
    if (!Number.isInteger(qtyNum) || qtyNum < 1 || qtyNum > 1000) {
      return res.status(400).json({ error: 'INVALID_QUANTITY', message: 'quantity must be an integer between 1 and 1000.' });
    }
    if (startDate && endDate) {
      const s = new Date(startDate);
      const e = new Date(endDate);
      if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) {
        return res.status(400).json({ error: 'INVALID_DATES', message: 'Valid startDate <= endDate required.' });
      }
    }

    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        error: 'MISSING_DATES',
        message: 'startDate and endDate query parameters are required.'
      });
    }

    const availability = await checkAvailability(id, startDate, endDate, Number(quantity));

    res.json({
      success: true,
      ...availability
    });
  } catch (error) {
    next(error);
  }
}

async function getAdminInventory(req, res, next) {
  try {
    let products = [];
    let totalPhysicalUnits = 0;
    let availableUnits = 0;
    let reservedUnits = 0;
    let withCustomerUnits = 0;
    let overdueUnits = 0;

    if (Product.db && Product.db.readyState === 1) {
      products = await Product.find().sort({ createdAt: -1 }).lean();
      totalPhysicalUnits = await InventoryUnit.countDocuments();
      availableUnits = await InventoryUnit.countDocuments({ status: 'AVAILABLE' });
      reservedUnits = await InventoryUnit.countDocuments({ status: 'RESERVED' });
      withCustomerUnits = await InventoryUnit.countDocuments({ status: 'WITH_CUSTOMER' });
      overdueUnits = await InventoryUnit.countDocuments({ status: 'OVERDUE' });

      for (const prod of products) {
        const uAvailRaw = await InventoryUnit.countDocuments({ productId: prod._id, status: 'AVAILABLE' });
        const uRes = await InventoryUnit.countDocuments({ productId: prod._id, status: 'RESERVED' });
        const uCust = await InventoryUnit.countDocuments({ productId: prod._id, status: 'WITH_CUSTOMER' });
        const uMaint = await InventoryUnit.countDocuments({ productId: prod._id, status: 'MAINTENANCE' });
        const holds = orderStore.getActiveHoldCountsForProduct(prod);
        const holdOverlay = holds.pending;
        const effectiveAvail = Math.max(0, uAvailRaw - holdOverlay);
        prod.id = String(prod._id);
        prod.availableUnits = effectiveAvail;
        prod.reservedUnits = uRes + holds.pending;
        prod.pendingUnits = holds.pending;
        prod.withCustomerUnits = uCust;
        prod.maintenanceUnits = uMaint;
        if (holdOverlay > 0) {
          availableUnits = Math.max(0, availableUnits - Math.min(uAvailRaw, holdOverlay));
          reservedUnits += Math.min(uAvailRaw, holdOverlay);
        }
      }
    }

    if (products.length === 0 && Array.isArray(SEED_PRODUCTS)) {
      const catalogList = orderStore.getAllCatalogProducts();
      const seedUnits = orderStore.buildDefaultSeedUnits();
      products = catalogList.map((p, idx) => {
        const pid = String(p.id || idx + 1);
        const stock = Number(p.stockCount || 3);
        const holds = orderStore.getActiveHoldCountsForProduct(p);
        const maintCount = seedUnits.filter(u => String(u.productId) === pid && u.status === 'MAINTENANCE').length;
        const avail = Math.max(0, stock - holds.totalHeld - maintCount);
        totalPhysicalUnits += stock;
        availableUnits += avail;
        reservedUnits += Math.min(stock, holds.reserved + holds.pending);
        withCustomerUnits += Math.min(stock, holds.withCustomer);
        return {
          ...p,
          id: pid,
          _id: pid,
          availableUnits: avail,
          reservedUnits: Math.min(stock, holds.reserved + holds.pending),
          pendingUnits: holds.pending,
          withCustomerUnits: Math.min(stock, holds.withCustomer),
          maintenanceUnits: maintCount
        };
      });
    }

    const categories = [...new Set(products.map(p => p.category))];

    res.json({
      success: true,
      products,
      summary: {
        totalProducts: products.length,
        totalPhysicalUnits,
        availableUnits,
        reservedUnits,
        withCustomerUnits,
        overdueUnits
      },
      categories
    });
  } catch (error) {
    next(error);
  }
}

async function getAdminCalendar(req, res, next) {
  try {
    let units = [];
    if (InventoryUnit.db && InventoryUnit.db.readyState === 1) {
      units = await InventoryUnit.find().populate('productId').lean();
      const orders = await Order.find({
        status: { $in: ['RESERVED', 'PICKUP_SCHEDULED', 'WITH_CUSTOMER', 'OVERDUE'] }
      }).lean();

      units = units.map(unit => {
        const matchingOrders = orders.filter(o => (o.items || []).some(i => i.unitId === unit.unitId));
        const blocks = [];

        matchingOrders.forEach(o => {
          blocks.push({
            startDate: o.startDate,
            endDate: o.endDate,
            type: 'RESERVATION',
            status: o.status,
            orderNumber: o.orderNumber,
            customerName: o.customerDetails?.name,
            title: `${o.orderNumber} (${o.customerDetails?.name || 'Customer'})`
          });

          if (o.bufferEndDate && new Date(o.bufferEndDate) > new Date(o.endDate)) {
            blocks.push({
              startDate: o.endDate,
              endDate: o.bufferEndDate,
              type: 'BUFFER',
              status: 'BUFFER',
              title: `4h Maintenance Buffer (${unit.unitId})`
            });
          }
        });

        if (unit.status === 'MAINTENANCE') {
          blocks.push({
            startDate: unit.updatedAt || new Date(),
            endDate: new Date(new Date().getTime() + 4 * 60 * 60 * 1000),
            type: 'MAINTENANCE',
            status: 'MAINTENANCE',
            title: `Turnaround Inspection`
          });
        }

        return {
          unitId: unit.unitId,
          serialNumber: unit.serialNumber,
          productName: unit.productId?.name || 'Equipment Unit',
          status: unit.status,
          conditionGrade: unit.conditionGrade,
          blocks
        };
      });
    }

    if (units.length === 0) {
      const seedUnits = orderStore.buildDefaultSeedUnits();
      const liveOrders = orderStore.getOrders().filter(o =>
        ['PENDING_PAYMENT', 'RESERVED', 'PICKUP_SCHEDULED', 'WITH_CUSTOMER', 'OVERDUE'].includes(o.status)
      );

      units = seedUnits.map(u => {
        const blocks = [];
        liveOrders.forEach(o => {
          const matchesUnit = (o.items || []).some(i =>
            String(i.unitId) === String(u.unitId) ||
            (String(i.productId) === String(u.productId) && u.unitId.endsWith('-U1'))
          );
          if (matchesUnit) {
            blocks.push({
              startDate: o.startDate,
              endDate: o.endDate,
              type: 'RESERVATION',
              status: o.status,
              orderNumber: o.orderNumber,
              customerName: o.customerName,
              title: `${o.orderNumber} (${o.customerName || 'Customer'})`
            });
          }
        });
        return {
          unitId: u.unitId,
          serialNumber: u.serialNumber,
          productName: u.productName,
          status: blocks.length > 0 ? 'RESERVED' : u.status,
          conditionGrade: u.conditionGrade,
          blocks
        };
      });
    }

    res.json({
      success: true,
      units
    });
  } catch (error) {
    next(error);
  }
}

async function getProductCalendar(req, res, next) {
  try {
    const { id } = req.params;
    const timeline = await getProductTimeline(id);

    res.json({
      success: true,
      productId: id,
      timeline
    });
  } catch (error) {
    next(error);
  }
}

const ALLOWED_UNIT_STATUSES = new Set(['AVAILABLE', 'RESERVED', 'WITH_CUSTOMER', 'MAINTENANCE', 'RETIRED']);

function _safeImageUrl(url, fallback) {
  const raw = String(url || '').trim();
  if (!raw) return fallback;
  return /^(https?:\/\/|\/images\/|images\/)/i.test(raw) ? raw : fallback;
}

async function createAdminProduct(req, res, next) {
  try {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) {
      return res.status(400).json({ success: false, error: 'Product name is required.' });
    }

    const parsedStock = Number(body.stockCount ?? body.stock ?? 1);
    const parsedRate = Number(body.dailyRate ?? body.price ?? 1000);
    const parsedDeposit = Number(body.securityDeposit ?? 2000);
    const parsedBuffer = Number(body.maintenanceBufferHours ?? 4);
    if (!Number.isFinite(parsedStock) || parsedStock < 1 || parsedStock > 10000
      || !Number.isFinite(parsedRate) || parsedRate < 0
      || !Number.isFinite(parsedDeposit) || parsedDeposit < 0
      || !Number.isFinite(parsedBuffer) || parsedBuffer < 0) {
      return res.status(400).json({ success: false, error: 'INVALID_INPUT', message: 'Product stock, pricing, deposit, and buffer must be valid non-negative numbers.' });
    }

    const stockCount = Math.min(10000, Math.max(1, Math.round(parsedStock)));
    const dailyRate = Math.max(0, parsedRate);
    const sku = String(body.sku || `SKU-${Date.now().toString(36)}`).toUpperCase();
    const safeImg = _safeImageUrl(body.imageUrl, 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80');

    if (Product.db && Product.db.readyState === 1) {
      const product = await Product.create({
        name,
        sku,
        category: String(body.category || 'Electronics').trim(),
        stockCount,
        imageUrl: safeImg,
        description: String(body.description || 'Verified luxury rental asset.').trim(),
        dailyRate,
        hourlyRate: (Number.isFinite(Number(body.hourlyRate)) && Number(body.hourlyRate) >= 0) ? Number(body.hourlyRate) : Math.round(dailyRate / 6),
        weeklyRate: (Number.isFinite(Number(body.weeklyRate)) && Number(body.weeklyRate) >= 0) ? Number(body.weeklyRate) : Math.round(dailyRate * 5.5),
        securityDeposit: parsedDeposit,
        maintenanceBufferHours: parsedBuffer,
        isRentable: body.isRentable !== false && body.isRentable !== 'false'
      });

      const unitPrefix = sku.split('-').slice(0, 2).join('-') || 'UNIT';
      const unitDocs = [];
      for (let i = 1; i <= stockCount; i++) {
        unitDocs.push({
          productId: product._id,
          unitId: `${unitPrefix}-U${i}-${Date.now().toString(36).slice(-3).toUpperCase()}`,
          serialNumber: `SN-${unitPrefix}-${100 + i}`,
          status: 'AVAILABLE'
        });
      }
      if (unitDocs.length > 0) await InventoryUnit.insertMany(unitDocs);

      return res.json({
        success: true,
        product: { ...product.toObject(), id: String(product._id) }
      });
    }

    const created = orderStore.addCustomProduct({
      name,
      category: String(body.category || 'Electronics').trim(),
      description: String(body.description || 'Verified luxury rental asset.').trim(),
      imageUrl: safeImg,
      hourlyRate: body.hourlyRate,
      weeklyRate: body.weeklyRate,
      securityDeposit: parsedDeposit,
      maintenanceBufferHours: parsedBuffer,
      isRentable: body.isRentable,
      sku,
      stockCount,
      dailyRate
    });
    return res.json({ success: true, product: created });
  } catch (error) {
    next(error);
  }
}

async function updateAdminProduct(req, res, next) {
  try {
    const { id } = req.params;
    const body = req.body || {};
    const updates = {};

    if (body.name !== undefined) updates.name = String(body.name).trim();
    if (body.category !== undefined) updates.category = String(body.category).trim();
    if (body.stockCount !== undefined) {
      const s = Number(body.stockCount);
      if (!Number.isFinite(s) || s < 1 || s > 10000) return res.status(400).json({ success: false, error: 'INVALID_INPUT', message: 'stockCount must be 1..10000.' });
      updates.stockCount = Math.round(s);
    }
    if (body.dailyRate !== undefined) {
      const r = Number(body.dailyRate);
      if (!Number.isFinite(r) || r < 0) return res.status(400).json({ success: false, error: 'INVALID_INPUT', message: 'dailyRate must be >= 0.' });
      updates.dailyRate = r;
    }
    if (body.maintenanceBufferHours !== undefined) {
      const b = Number(body.maintenanceBufferHours);
      if (!Number.isFinite(b) || b < 0 || b > 720) return res.status(400).json({ success: false, error: 'INVALID_INPUT', message: 'maintenanceBufferHours must be 0..720.' });
      updates.maintenanceBufferHours = b;
    }
    if (body.securityDeposit !== undefined) {
      const d = Number(body.securityDeposit);
      if (!Number.isFinite(d) || d < 0) return res.status(400).json({ success: false, error: 'INVALID_INPUT', message: 'securityDeposit must be >= 0.' });
      updates.securityDeposit = d;
    }
    if (body.description !== undefined) updates.description = String(body.description).trim();
    if (body.isRentable !== undefined) updates.isRentable = body.isRentable !== false && body.isRentable !== 'false';

    if (Product.db && Product.db.readyState === 1 && /^[0-9a-fA-F]{24}$/.test(id)) {
      const updated = await Product.findByIdAndUpdate(id, updates, { new: true }).lean();
      if (!updated) return res.status(404).json({ success: false, error: 'Product not found' });
      return res.json({ success: true, product: { ...updated, id: String(updated._id) } });
    }

    const updated = orderStore.updateCatalogProduct(id, updates);
    return res.json({ success: true, product: updated });
  } catch (error) {
    next(error);
  }
}

async function updateProductBuffer(req, res, next) {
  req.params.id = req.params.productId;
  return updateAdminProduct(req, res, next);
}

async function getAdminUnits(req, res, next) {
  try {
    const { productId } = req.query;
    let units = [];

    if (InventoryUnit.db && InventoryUnit.db.readyState === 1) {
      const filter = productId && /^[0-9a-fA-F]{24}$/.test(productId) ? { productId } : {};
      const dbUnits = await InventoryUnit.find(filter).populate('productId').lean();
      units = dbUnits.map(u => ({
        unitId: u.unitId,
        serialNumber: u.serialNumber,
        status: u.status,
        location: u.location || 'Depot Central Bay 1',
        maintenanceStatus: u.maintenanceNotes || (u.status === 'MAINTENANCE' ? 'Workshop Diagnostics & Servicing' : 'Passed Inspection & Ready')
      }));
    }

    if (units.length === 0) {
      const allUnits = orderStore.buildDefaultSeedUnits();
      units = productId
        ? allUnits.filter(u => String(u.productId) === String(productId) || String(u.unitId).toUpperCase().startsWith(String(productId).toUpperCase()))
        : allUnits;
    }

    res.json({ success: true, units });
  } catch (error) {
    next(error);
  }
}

async function updateUnitStatus(req, res, next) {
  try {
    const { unitId } = req.params;
    const { status = 'AVAILABLE', maintenanceStatus = '' } = req.body || {};
    const cleanStatus = String(status).trim().toUpperCase();
    if (!ALLOWED_UNIT_STATUSES.has(cleanStatus)) {
      return res.status(400).json({ success: false, error: 'INVALID_STATUS', message: 'Unsupported inventory unit status.' });
    }

    if (InventoryUnit.db && InventoryUnit.db.readyState === 1) {
      const updated = await InventoryUnit.findOneAndUpdate(
        { unitId },
        { status: cleanStatus, maintenanceNotes: String(maintenanceStatus || '') },
        { new: true }
      ).lean();
      if (updated) return res.json({ success: true, unit: updated });
    }

    const unit = orderStore.setUnitStatus(unitId, cleanStatus, String(maintenanceStatus || ''));
    res.json({ success: true, unit });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getCategories,
  getProducts,
  getProductById,
  checkProductAvailability,
  getAdminInventory,
  getAdminCalendar,
  getProductCalendar,
  createAdminProduct,
  updateAdminProduct,
  updateProductBuffer,
  getAdminUnits,
  updateUnitStatus
};
