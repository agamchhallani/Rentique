const { transporter, fromEmail, fromName } = require('../config/mailer');
const logger = require('../utils/logger');

async function sendOtpEmail(recipientEmail, otp) {
  const cleanRecipient = String(recipientEmail || '').replace(/[\r\n]/g, '').trim();
  const cleanOtp = String(otp || '').replace(/\D/g, '').slice(0, 8);
  const subject = `Your RENTIQUE Verification Code is ${cleanOtp}`;

  const sender = (process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || fromEmail).replace(/[\r\n]/g, '').trim();
  const rawSenderDisplayName = process.env.SMTP_FROM_NAME || fromName || 'RENTIQUE';
  const senderDisplayName = rawSenderDisplayName.replace(/[\r\n"']/g, '').trim();

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <title>Rentique Verification Code</title>
    </head>
    <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px 12px; color: #1e293b;">
      <div style="max-width: 540px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.06), 0 8px 10px -6px rgba(0,0,0,0.04); border: 1px solid #e2e8f0;">

        <!-- Luxury Brand Header -->
        <div style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 32px 24px; text-align: center; border-bottom: 2px solid #eab308;">
          <h1 style="margin: 0; font-size: 24px; font-weight: 800; color: #ffffff; letter-spacing: -0.02em;">
            Rentique <span style="color: #facc15; font-weight: 400; font-size: 18px;">LUXE</span>
          </h1>
          <p style="margin: 6px 0 0 0; color: #94a3b8; font-size: 11px; text-transform: uppercase; letter-spacing: 0.18em;">
            THE CURATED SHARING NETWORK
          </p>
        </div>

        <!-- Body Content -->
        <div style="padding: 36px 32px; text-align: center;">
          <h2 style="margin: 0 0 8px 0; font-size: 20px; font-weight: 700; color: #0f172a;">
            Security Verification Code
          </h2>
          <p style="margin: 0 0 28px 0; color: #64748b; font-size: 14px; line-height: 1.5;">
            Use the 6-digit one-time password below to complete your verification and securely access your account.
          </p>

          <!-- 6-digit OTP Box -->
          <div style="background: #fffdf5; border: 2px dashed #eab308; border-radius: 14px; padding: 20px 28px; display: inline-block; margin: 0 auto 28px auto;">
            <span style="font-family: 'Courier New', Courier, monospace; font-size: 38px; font-weight: 800; letter-spacing: 12px; color: #b45309; text-indent: 12px; display: block;">
              ${cleanOtp}
            </span>
          </div>

          <p style="margin: 0 0 16px 0; font-size: 13px; color: #94a3b8;">
            ⏱️ This verification code is valid for <strong>10 minutes</strong>.
          </p>

          <div style="background: #f1f5f9; border-radius: 8px; padding: 12px 16px; margin-top: 24px; text-align: left;">
            <p style="margin: 0; font-size: 12px; color: #475569; line-height: 1.4;">
              🔒 <strong>Security Notice:</strong> Never share this code with anyone. Rentique staff will never ask for your verification code. If you did not request this code, you can safely ignore this email.
            </p>
          </div>
        </div>

        <!-- Footer -->
        <div style="background: #f8fafc; padding: 20px; text-align: center; border-top: 1px solid #e2e8f0; font-size: 12px; color: #94a3b8;">
          © ${new Date().getFullYear()} Rentique Luxe Operations • All rights reserved.
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    const info = await transporter.sendMail({
      from: `"${senderDisplayName}" <${sender}>`,
      to: cleanRecipient,
      subject,
      html,
      text: `Your Rentique verification code is: ${cleanOtp}. It expires in 10 minutes.`
    });

    logger.info(`📧 Real OTP Email dispatched to ${cleanRecipient} (MessageId: ${info.messageId})`);
    return { success: true, messageId: info.messageId };
  } catch (err) {
    logger.error(`❌ Failed to deliver OTP email to ${cleanRecipient}: ${err.message}`);
    return { success: false, error: err.message };
  }
}

module.exports = {
  sendOtpEmail
};
