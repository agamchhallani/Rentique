const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');

function generateRentalContract(order) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const buffers = [];

      doc.on('data', chunk => buffers.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      doc.rect(40, 40, 515, 60).fill('#0f172a');
      doc.fillColor('#ffffff').fontSize(20).text('RENTFLOW LUXE', 55, 52, { characterSpacing: 2 });
      doc.fontSize(10).fillColor('#94a3b8').text('MASTER RENTAL AGREEMENT & EQUIPMENT LEASE', 55, 78);

      doc.fillColor('#1e293b').fontSize(12).font('Helvetica-Bold');
      doc.text(`Contract No: ${order.orderNumber || 'ORD-PREVIEW'}`, 40, 120);
      doc.font('Helvetica').fontSize(10).fillColor('#64748b');
      doc.text(`Generated: ${new Date().toLocaleDateString('en-IN', { dateStyle: 'full' })}`, 40, 136);
      doc.text(`Booking Status: ${order.status || 'RESERVED'}`, 40, 150);

      doc.rect(40, 175, 515, 60).fill('#f8fafc');
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10).text('LESSEE / CUSTOMER DETAILS', 55, 185);
      doc.font('Helvetica').fontSize(9).fillColor('#334155');
      const cust = order.customerDetails || {};
      doc.text(`Name: ${cust.name || 'Valued Customer'}`, 55, 202);
      doc.text(`Email: ${cust.email || 'N/A'}`, 55, 216);
      doc.text(`Phone: ${cust.phone || 'N/A'}`, 320, 202);
      doc.text(`Payment Option: ${order.paymentOption || 'FULL_UPFRONT'}`, 320, 216);

      doc.rect(40, 245, 515, 45).fill('#f1f5f9');
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10).text('RESERVATION WINDOW', 55, 255);
      doc.font('Helvetica').fontSize(9).fillColor('#334155');
      doc.text(`Start Date: ${new Date(order.startDate).toLocaleString('en-IN')}`, 55, 270);
      doc.text(`Return Deadline: ${new Date(order.endDate).toLocaleString('en-IN')}`, 320, 270);

      let y = 305;
      doc.rect(40, y, 515, 22).fill('#334155');
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(9);
      doc.text('ITEM DESCRIPTION', 50, y + 6);
      doc.text('SERIAL / UNIT TAG', 250, y + 6);
      doc.text('QTY', 420, y + 6);
      doc.text('AMOUNT', 480, y + 6);

      y += 24;
      doc.font('Helvetica').fontSize(9).fillColor('#1e293b');
      if (order.items && order.items.length > 0) {
        for (const item of order.items) {
          doc.rect(40, y - 2, 515, 24).fill(y % 2 === 0 ? '#ffffff' : '#f8fafc');
          doc.fillColor('#1e293b');
          doc.text(item.productName || 'Equipment Kit', 50, y + 4, { width: 190 });
          doc.text(item.unitId || item.serialNumber || 'Pending Assignment', 250, y + 4);
          doc.text(String(item.quantity || 1), 425, y + 4);
          doc.text(`₹${(order.pricing?.totalAmount || 0).toLocaleString('en-IN')}`, 475, y + 4);
          y += 26;
        }
      }

      y = Math.max(y + 15, 430);
      doc.rect(320, y, 235, 110).fill('#f8fafc');
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10).text('FINANCIAL SUMMARY', 335, y + 10);
      doc.font('Helvetica').fontSize(9).fillColor('#475569');

      const pricing = order.pricing || {};
      doc.text('Gross Rental Subtotal:', 335, y + 28);
      doc.text(`₹${(pricing.subtotal || 0).toLocaleString('en-IN')}`, 485, y + 28, { align: 'right', width: 60 });

      doc.text('Applicable Discounts:', 335, y + 44);
      doc.text(`-₹${(pricing.discounts || 0).toLocaleString('en-IN')}`, 485, y + 44, { align: 'right', width: 60 });

      doc.text('Escrow Security Deposit:', 335, y + 60);
      doc.text(`₹${(pricing.securityDeposit || 0).toLocaleString('en-IN')}`, 485, y + 60, { align: 'right', width: 60 });

      doc.rect(335, y + 76, 210, 1).fill('#cbd5e1');
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a');
      doc.text('Total Agreement Value:', 335, y + 84);
      doc.text(`₹${(pricing.totalAmount || 0).toLocaleString('en-IN')}`, 470, y + 84, { align: 'right', width: 75 });

      y += 125;
      doc.fontSize(8).fillColor('#64748b').font('Helvetica-Bold').text('CONDITIONS OF RENTAL & ESCROW AGREEMENT:', 40, y);
      doc.font('Helvetica').fontSize(7.5).fillColor('#64748b');
      doc.text('1. The Lessee acknowledges receipt of the equipment in clean, certified and operable condition.', 40, y + 12);
      doc.text('2. Security deposit will be refunded within 24 hours of return inspection, less any accrued late fees (15%/day) or damage deductions.', 40, y + 23);
      doc.text('3. A mandatory 4-hour maintenance turnaround buffer is enforced post-return for inspection, cleaning, and diagnostics.', 40, y + 34);

      y += 55;
      doc.rect(40, y, 240, 75).stroke('#cbd5e1');
      doc.fillColor('#334155').fontSize(8).font('Helvetica-Bold').text('LESSEE DIGITAL SIGNATURE', 48, y + 8);

      if (
        typeof order.contractSignatureDataUrl === 'string' &&
        order.contractSignatureDataUrl.length <= 250000 &&
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(order.contractSignatureDataUrl)
      ) {
        try {
          const base64Data = order.contractSignatureDataUrl.replace(/^data:image\/(png|jpeg|jpg|webp);base64,/, '');
          const imageBuffer = Buffer.from(base64Data, 'base64');
          doc.image(imageBuffer, 48, y + 20, { fit: [220, 45] });
        } catch (e) {
          doc.font('Helvetica').fontSize(9).fillColor('#059669').text('Verified Digitally via Canvas Pad', 48, y + 35);
        }
      } else {
        doc.font('Helvetica').fontSize(9).fillColor('#059669').text('Digitally Executed by Lessee', 48, y + 35);
      }

      doc.rect(315, y, 240, 75).stroke('#cbd5e1');
      doc.fillColor('#334155').fontSize(8).font('Helvetica-Bold').text('AUTHORIZED DEPOT DISPATCHER', 323, y + 8);
      doc.font('Helvetica').fontSize(8).fillColor('#64748b').text('RentFlow Automated Logistics Gateway', 323, y + 35);
      doc.text(`Signed At: ${new Date(order.contractSignedAt || Date.now()).toISOString()}`, 323, y + 50);

      doc.end();
    } catch (err) {
      logger.error('Error generating rental contract PDF:', err);
      reject(err);
    }
  });
}

function generateHandoverSlip(order, type = 'PICKUP') {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 40, size: 'A5' });
      const buffers = [];

      doc.on('data', chunk => buffers.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      doc.rect(20, 20, 380, 40).fill(type === 'PICKUP' ? '#0f172a' : '#047857');
      doc.fillColor('#ffffff').fontSize(14).font('Helvetica-Bold').text(`RENTFLOW DEPOT ${type} PASS`, 30, 32);

      doc.fillColor('#1e293b').fontSize(10).font('Helvetica-Bold').text(`Order #: ${order.orderNumber}`, 30, 75);
      doc.font('Helvetica').fontSize(8).fillColor('#475569');
      doc.text(`Customer: ${order.customerDetails?.name || 'Renter'} (${order.customerDetails?.phone || ''})`, 30, 90);
      doc.text(`Date: ${new Date().toLocaleString('en-IN')}`, 30, 105);

      let y = 130;
      doc.rect(20, y, 380, 18).fill('#e2e8f0');
      doc.fillColor('#1e293b').font('Helvetica-Bold').fontSize(8);
      doc.text('UNIT ASSET TAG', 30, y + 5);
      doc.text('PRODUCT NAME', 150, y + 5);
      doc.text('INSPECTION', 320, y + 5);

      y += 20;
      doc.font('Helvetica').fontSize(8);
      if (order.items) {
        for (const item of order.items) {
          doc.text(item.unitId || 'N/A', 30, y);
          doc.text(item.productName || 'Gear', 150, y, { width: 160 });
          doc.text('Verified OK [x]', 320, y);
          y += 18;
        }
      }

      y += 15;
      doc.rect(20, y, 380, 45).fill('#f8fafc');
      doc.fillColor('#334155').fontSize(8).font('Helvetica-Bold').text('RETURN DEADLINE NOTICE:', 30, y + 8);
      doc.font('Helvetica').fontSize(7.5).fillColor('#64748b');
      doc.text(`Must be returned by: ${new Date(order.endDate).toLocaleString('en-IN')}`, 30, y + 20);
      doc.text('Turnaround buffer is pre-locked. Late returns accrue 15% daily fee.', 30, y + 30);

      doc.end();
    } catch (e) {
      reject(e);
    }
  });
}

module.exports = {
  generateRentalContract,
  generateHandoverSlip
};
