const Order = require('../models/Order');
const Product = require('../models/Product');
const InventoryUnit = require('../models/InventoryUnit');
const orderStore = require('../services/orderStore');
const { SEED_PRODUCTS } = require('../seed/seedData');
const { generateExcelReport, generatePdfReport, generateCsvReport } = require('../services/exportService');
const logger = require('../utils/logger');

async function getMergedOrdersAndCatalog() {
  let dbOrders = [];
  let products = [];
  let totalUnits = 0;
  let unitsWithCustomer = 0;

  if (Order.db && Order.db.readyState === 1) {
    dbOrders = await Order.find().sort({ createdAt: -1 }).populate('items.productId').lean();
    products = await Product.find().lean();
    totalUnits = await InventoryUnit.countDocuments();
    unitsWithCustomer = await InventoryUnit.countDocuments({ status: 'WITH_CUSTOMER' });
  }

  const seen = new Set();
  const orders = [];
  for (const o of [...orderStore.getOrders(), ...dbOrders]) {
    const key = String(o.orderNumber || o.id || o._id);
    if (!seen.has(key)) {
      seen.add(key);
      orders.push(o);
    }
  }

  if (products.length === 0 && Array.isArray(SEED_PRODUCTS)) {
    products = SEED_PRODUCTS;
    totalUnits = products.reduce((s, p) => s + Number(p.stockCount || 3), 0);
  }

  return { orders, products, totalUnits, unitsWithCustomer };
}

async function getReports(req, res, next) {
  try {
    const { orders, products, totalUnits, unitsWithCustomer } = await getMergedOrdersAndCatalog();

    const activeStatuses = ['PENDING_PAYMENT', 'RESERVED', 'PICKUP_SCHEDULED', 'WITH_CUSTOMER', 'RETURN_DUE', 'OVERDUE'];
    const totalRevenue = orders
      .filter(o => o.status !== 'CANCELLED')
      .reduce((sum, o) => sum + (o.pricing?.totalAmount || o.totalAmount || 0), 0);

    const totalBookings = orders.length;
    const activeRentals = orders.filter(o => activeStatuses.includes(o.status)).length;
    const overdueCount = orders.filter(o => o.status === 'OVERDUE').length;
    const avgRentalValue = totalBookings > 0 ? Math.round(totalRevenue / totalBookings) : 0;

    const deployedOrReserved = unitsWithCustomer + orders.filter(o => o.status === 'RESERVED' || o.status === 'PENDING_PAYMENT').length;
    const utilizationRate = totalUnits > 0
      ? Math.min(100, Math.round((deployedOrReserved / totalUnits) * 100))
      : 0;

    const productRentCounts = {};
    const productRevenue = {};
    orders.forEach(o => {
      (o.items || []).forEach(i => {
        const name = i.productName || 'Equipment Kit';
        productRentCounts[name] = (productRentCounts[name] || 0) + 1;
        productRevenue[name] = (productRevenue[name] || 0) + (o.pricing?.totalAmount || 0);
      });
    });

    const mostRented = Object.entries(productRentCounts)
      .map(([name, count]) => ({ name, count, bookings: count, revenue: productRevenue[name] || 0 }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const customerMap = {};
    orders.forEach(o => {
      const email = o.customerEmail || o.customerDetails?.email || 'customer@rentflow.io';
      const name = o.customerName || o.customerDetails?.name || email.split('@')[0];
      if (!customerMap[email]) {
        customerMap[email] = { name, email, bookings: 0, totalSpend: 0 };
      }
      customerMap[email].bookings += 1;
      customerMap[email].totalSpend += (o.pricing?.totalAmount || 0);
    });
    const topCustomers = Object.values(customerMap).sort((a, b) => b.totalSpend - a.totalSpend).slice(0, 5);

    res.json({
      success: true,
      kpis: {
        totalRevenue,
        totalBookings,
        activeRentals,
        overdueCount,
        overdueRentals: overdueCount,
        utilizationRate,
        utilization: utilizationRate,
        avgRentalValue,
        totalFleetSize: totalUnits,
        totalProducts: products.length,
        deployedUnits: deployedOrReserved
      },
      mostRented,
      topCustomers,
      recentOrders: orders.slice(0, 10)
    });
  } catch (error) {
    next(error);
  }
}

async function getAdminStats(req, res, next) {
  try {
    const { orders, products } = await getMergedOrdersAndCatalog();
    const totalRevenue = orders
      .filter(o => o.status !== 'CANCELLED')
      .reduce((sum, o) => sum + (o.pricing?.totalAmount || o.totalAmount || 0), 0);
    const activeRentals = orders.filter(o =>
      ['PENDING_PAYMENT', 'RESERVED', 'PICKUP_SCHEDULED', 'WITH_CUSTOMER', 'RETURN_DUE', 'OVERDUE'].includes(o.status)
    ).length;

    res.json({
      success: true,
      totalRevenue,
      activeRentals,
      totalProducts: products.length,
      recentOrders: orders.slice(0, 10)
    });
  } catch (error) {
    next(error);
  }
}

async function exportPdf(req, res, next) {
  try {
    const { orders, products } = await getMergedOrdersAndCatalog();

    const totalRevenue = orders.reduce((sum, o) => sum + (o.pricing?.totalAmount || 0), 0);
    const activeRentals = orders.filter(o => ['RESERVED', 'WITH_CUSTOMER'].includes(o.status)).length;
    const overdueCount = orders.filter(o => o.status === 'OVERDUE').length;

    const pdfBuffer = await generatePdfReport({
      orders,
      products,
      kpis: { totalRevenue, activeRentals, overdueCount, utilizationRate: 82 }
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="RentFlow_Executive_Report.pdf"');
    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
}

async function exportXlsx(req, res, next) {
  try {
    const { orders, products } = await getMergedOrdersAndCatalog();

    const buffer = await generateExcelReport({ orders, products });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="RentFlow_Operations_Ledger.xlsx"');
    res.send(buffer);
  } catch (error) {
    next(error);
  }
}

async function exportCsv(req, res, next) {
  try {
    const { orders } = await getMergedOrdersAndCatalog();
    const csvData = generateCsvReport(orders);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="RentFlow_Orders_Export.csv"');
    res.send(csvData);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getReports,
  getAdminStats,
  exportPdf,
  exportXlsx,
  exportCsv
};
