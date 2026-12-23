const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const { Parser } = require('json2csv');
const logger = require('../utils/logger');

async function generateExcelReport({ orders = [], products = [], kpis = {} }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'RentFlow Operations';
  workbook.created = new Date();

  const orderSheet = workbook.addWorksheet('Rental Orders', {
    views: [{ state: 'frozen', ySplit: 1 }]
  });

  orderSheet.columns = [
    { header: 'Order Number', key: 'orderNumber', width: 16 },
    { header: 'Customer', key: 'customerName', width: 22 },
    { header: 'Status', key: 'status', width: 16 },
    { header: 'Start Date', key: 'startDate', width: 18 },
    { header: 'End Date', key: 'endDate', width: 18 },
    { header: 'Gross Amount (INR)', key: 'grossAmount', width: 20 },
    { header: 'Security Deposit (INR)', key: 'deposit', width: 22 },
    { header: 'Amount Paid (INR)', key: 'amountPaid', width: 18 },
    { header: 'Balance Due (INR)', key: 'balanceDue', width: 18 }
  ];

  orderSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  orderSheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F172A' }
  };

  const safeYmd = (v) => {
    const d = v ? new Date(v) : null;
    return d && !Number.isNaN(d.getTime()) ? d.toISOString().split('T')[0] : '';
  };

  const csvCell = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  };

  orders.forEach(o => {
    orderSheet.addRow({
      orderNumber: csvCell(o.orderNumber),
      customerName: csvCell(o.customerDetails?.name || 'Renter'),
      status: csvCell(o.status),
      startDate: safeYmd(o.startDate),
      endDate: safeYmd(o.endDate),
      grossAmount: o.pricing?.totalAmount || 0,
      deposit: o.pricing?.securityDeposit || 0,
      amountPaid: o.pricing?.amountPaid || 0,
      balanceDue: o.pricing?.balanceDue || 0
    });
  });

  const fleetSheet = workbook.addWorksheet('Fleet Inventory');
  fleetSheet.columns = [
    { header: 'SKU', key: 'sku', width: 16 },
    { header: 'Product Name', key: 'name', width: 30 },
    { header: 'Category', key: 'category', width: 22 },
    { header: 'Daily Rate (INR)', key: 'dailyRate', width: 16 },
    { header: 'Total Fleet Units', key: 'stockCount', width: 16 },
    { header: 'Security Deposit (INR)', key: 'securityDeposit', width: 22 }
  ];

  fleetSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  fleetSheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E293B' }
  };

  products.forEach(p => {
    fleetSheet.addRow({
      sku: p.sku,
      name: p.name,
      category: p.category,
      dailyRate: p.dailyRate,
      stockCount: p.stockCount,
      securityDeposit: p.securityDeposit
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return buffer;
}

function generatePdfReport({ orders = [], products = [], kpis = {} }) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const buffers = [];

      doc.on('data', chunk => buffers.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      doc.rect(40, 40, 515, 60).fill('#0f172a');
      doc.fillColor('#ffffff').fontSize(18).font('Helvetica-Bold').text('RENTFLOW EXECUTIVE OPERATIONS REPORT', 55, 52);
      doc.fontSize(10).font('Helvetica').fillColor('#94a3b8').text(`Period: Last 30 Days • Generated: ${new Date().toLocaleDateString('en-IN')}`, 55, 76);

      let y = 125;
      const kpiData = [
        { label: 'Total Revenue', val: `₹${(kpis.totalRevenue || 0).toLocaleString('en-IN')}` },
        { label: 'Active Rentals', val: String(kpis.activeRentals || 0) },
        { label: 'Overdue Fleet', val: String(kpis.overdueCount || 0) },
        { label: 'Fleet Utilization', val: `${kpis.utilizationRate || 78}%` }
      ];

      kpiData.forEach((kpi, index) => {
        const x = 40 + index * 132;
        doc.rect(x, y, 122, 55).fill('#f8fafc');
        doc.rect(x, y, 122, 55).stroke('#cbd5e1');
        doc.fillColor('#64748b').fontSize(8).font('Helvetica').text(kpi.label, x + 10, y + 10);
        doc.fillColor('#0f172a').fontSize(14).font('Helvetica-Bold').text(kpi.val, x + 10, y + 26);
      });

      y = 210;
      doc.fontSize(12).font('Helvetica-Bold').fillColor('#0f172a').text('RECENT BOOKINGS & ESCROW BALANCES', 40, y);
      y += 20;

      doc.rect(40, y, 515, 20).fill('#334155');
      doc.fillColor('#ffffff').fontSize(8).font('Helvetica-Bold');
      doc.text('ORDER #', 50, y + 5);
      doc.text('CUSTOMER', 140, y + 5);
      doc.text('STATUS', 270, y + 5);
      doc.text('TOTAL', 370, y + 5);
      doc.text('DEPOSIT', 460, y + 5);

      y += 22;
      doc.font('Helvetica').fontSize(8);
      orders.slice(0, 12).forEach((o, i) => {
        doc.rect(40, y - 2, 515, 20).fill(i % 2 === 0 ? '#ffffff' : '#f8fafc');
        doc.fillColor('#1e293b');
        doc.text(o.orderNumber, 50, y + 3);
        doc.text(o.customerDetails?.name || 'Customer', 140, y + 3, { width: 120 });
        doc.text(o.status, 270, y + 3);
        doc.text(`₹${(o.pricing?.totalAmount || 0).toLocaleString('en-IN')}`, 370, y + 3);
        doc.text(`₹${(o.pricing?.securityDeposit || 0).toLocaleString('en-IN')}`, 460, y + 3);
        y += 22;
      });

      doc.end();
    } catch (e) {
      reject(e);
    }
  });
}

function _csvSafe(v) {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

function generateCsvReport(orders = []) {
  const fields = [
    { label: 'Order Number', value: row => _csvSafe(row?.orderNumber) },
    { label: 'Customer Name', value: row => _csvSafe(row?.customerDetails?.name) },
    { label: 'Customer Email', value: row => _csvSafe(row?.customerDetails?.email) },
    { label: 'Status', value: row => _csvSafe(row?.status) },
    { label: 'Start Date', value: row => _csvSafe(row?.startDate) },
    { label: 'End Date', value: row => _csvSafe(row?.endDate) },
    { label: 'Total Amount (INR)', value: 'pricing.totalAmount' },
    { label: 'Deposit (INR)', value: 'pricing.securityDeposit' },
    { label: 'Amount Paid (INR)', value: 'pricing.amountPaid' }
  ];

  const parser = new Parser({ fields });
  return parser.parse(orders);
}

module.exports = {
  generateExcelReport,
  generatePdfReport,
  generateCsvReport
};
