const { transporter, fromEmail, fromName } = require('../config/mailer');
const NotificationLog = require('../models/NotificationLog');
const logger = require('../utils/logger');

function _escHtml(v) {
  if (v === null || v === undefined) return '';
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendOrderConfirmation(order) {
  const recipient = order.customerDetails?.email;
  if (!recipient) return null;

  const subject = `Your RentFlow Booking is Confirmed — ${String(order.orderNumber || '').replace(/[\r\n]/g, '')}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
      <div style="background: #0f172a; padding: 20px; border-radius: 8px 8px 0 0; color: #fff;">
        <h2 style="margin: 0;">RENTFLOW LUXE</h2>
        <p style="margin: 5px 0 0 0; color: #94a3b8; font-size: 14px;">Booking Confirmation & Digital Receipt</p>
      </div>
      <div style="padding: 24px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 8px 8px;">
        <p>Dear <strong>${_escHtml(order.customerDetails?.name || 'Customer')}</strong>,</p>
        <p>Your equipment reservation <strong>${_escHtml(order.orderNumber)}</strong> has been secured and confirmed!</p>

        <div style="background: #f8fafc; padding: 15px; border-radius: 6px; margin: 20px 0;">
          <h4 style="margin: 0 0 10px 0; color: #0f172a;">Booking Details:</h4>
          <p style="margin: 4px 0; font-size: 14px;">📅 <strong>Pickup Date:</strong> ${_escHtml(new Date(order.startDate).toLocaleString('en-IN'))}</p>
          <p style="margin: 4px 0; font-size: 14px;">📅 <strong>Return Deadline:</strong> ${_escHtml(new Date(order.endDate).toLocaleString('en-IN'))}</p>
          <p style="margin: 4px 0; font-size: 14px;">💳 <strong>Total Paid:</strong> ₹${(order.pricing?.amountPaid || order.pricing?.totalAmount || 0).toLocaleString('en-IN')}</p>
          <p style="margin: 4px 0; font-size: 14px;">🛡️ <strong>Security Deposit Held:</strong> ₹${(order.pricing?.securityDeposit || 0).toLocaleString('en-IN')}</p>
        </div>

        <p style="font-size: 13px; color: #64748b;">
          A mandatory 4-hour turnaround buffer has been reserved for your gear following the return date.
          Please ensure returns are completed on time to avoid automated late penalties.
        </p>

        <p style="margin-top: 30px;">Best regards,<br><strong>RentFlow Logistics Team</strong></p>
      </div>
    </div>
  `;

  try {
    const result = await transporter.sendMail({
      from: `"${String(fromName || '').replace(/[\r\n"']/g, '').trim()}" <${String(fromEmail || '').replace(/[\r\n]/g, '').trim()}>`,
      to: String(recipient || '').replace(/[\r\n]/g, '').trim(),
      subject,
      html
    });
    return result;
  } catch (err) {
    logger.warn('Failed to send confirmation email:', err.message);
    return null;
  }
}

async function sendPreReturnReminder(order, leadDays = 2) {
  const recipient = order.customerDetails?.email;
  if (!recipient) return false;

  try {
    if (NotificationLog.db && NotificationLog.db.readyState === 1) {
      const existing = await NotificationLog.findOne({
        orderId: order._id,
        type: 'RETURN_REMINDER'
      });
      if (existing) {
        return false;
      }
    }
  } catch (e) {

  }

  const subject = `Reminder: Return Due in ${leadDays} Day(s) — Order ${String(order.orderNumber || '').replace(/[\r\n]/g, '')}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
      <div style="background: #d97706; padding: 20px; border-radius: 8px 8px 0 0; color: #fff;">
        <h2 style="margin: 0;">RENTFLOW LUXE</h2>
        <p style="margin: 5px 0 0 0; color: #fef3c7; font-size: 14px;">Upcoming Rental Return Notice</p>
      </div>
      <div style="padding: 24px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 8px 8px;">
        <p>Dear <strong>${_escHtml(order.customerDetails?.name || 'Customer')}</strong>,</p>
        <p>This is a friendly reminder that your rented equipment is due for return on:</p>
        <div style="background: #fffbeb; border-left: 4px solid #f59e0b; padding: 12px; margin: 15px 0;">
          <h3 style="margin: 0; color: #b45309;">${_escHtml(new Date(order.endDate).toLocaleString('en-IN'))}</h3>
        </div>
        <p>Items in your care:</p>
        <ul>
          ${(order.items || []).map(i => `<li><strong>${_escHtml(i.productName)}</strong> (Unit: ${_escHtml(i.unitId)})</li>`).join('')}
        </ul>
        <p style="font-size: 13px; color: #64748b;">
          Prompt returns ensure the 4-hour maintenance turnaround buffer can proceed smoothly for the next creator.
        </p>
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `"${String(fromName || '').replace(/[\r\n"']/g, '').trim()}" <${String(fromEmail || '').replace(/[\r\n]/g, '').trim()}>`,
      to: String(recipient || '').replace(/[\r\n]/g, '').trim(),
      subject,
      html
    });

    if (NotificationLog.db && NotificationLog.db.readyState === 1) {
      await NotificationLog.create({
        orderId: order._id,
        userId: order.userId,
        type: 'RETURN_REMINDER',
        channel: 'EMAIL',
        recipient,
        status: 'SENT'
      });
    }

    logger.info(`📧 Pre-return reminder sent to ${recipient} for Order ${order.orderNumber}`);
    return true;
  } catch (err) {
    logger.error('Error sending pre-return reminder:', err.message);
    return false;
  }
}

async function sendOverdueAlert(order, lateFeeAccrued) {
  const recipient = order.customerDetails?.email;
  if (!recipient) return false;

  const subject = `URGENT: Rental Overdue — Order ${String(order.orderNumber || '').replace(/[\r\n]/g, '')}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
      <div style="background: #dc2626; padding: 20px; border-radius: 8px 8px 0 0; color: #fff;">
        <h2 style="margin: 0;">RENTFLOW DEPOT ALERT</h2>
        <p style="margin: 5px 0 0 0; color: #fee2e2; font-size: 14px;">Urgent: Equipment Return Past Due</p>
      </div>
      <div style="padding: 24px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 8px 8px;">
        <p>Dear <strong>${_escHtml(order.customerDetails?.name || 'Customer')}</strong>,</p>
        <p>Your rental deadline of <strong>${_escHtml(new Date(order.endDate).toLocaleString('en-IN'))}</strong> has passed without depot check-in.</p>
        <p>As per the rental agreement, late fees are compounding at 15%/day:</p>
        <div style="background: #fef2f2; border-left: 4px solid #ef4444; padding: 12px; margin: 15px 0;">
          <h3 style="margin: 0; color: #b91c1c;">Current Accrued Late Fee: ₹${lateFeeAccrued.toLocaleString('en-IN')}</h3>
        </div>
        <p>Please return all units to Depot Central immediately or contact our operations desk.</p>
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `"${String(fromName || '').replace(/[\r\n"']/g, '').trim()}" <${String(fromEmail || '').replace(/[\r\n]/g, '').trim()}>`,
      to: String(recipient || '').replace(/[\r\n]/g, '').trim(),
      subject,
      html
    });
    return true;
  } catch (e) {
    logger.warn('Failed to send overdue alert:', e.message);
    return false;
  }
}

module.exports = {
  sendOrderConfirmation,
  sendPreReturnReminder,
  sendOverdueAlert
};
