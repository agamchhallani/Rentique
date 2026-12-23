const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '../../../API_KEYS_VAULT/.env') });
dotenv.config({ path: path.join(__dirname, '../.env') });

const nodemailer = require('nodemailer');

async function testGmailSmtp() {
  console.log('--- TESTING GMAIL SMTP CONFIGURATION ---');
  console.log('Host:', process.env.SMTP_HOST || 'smtp.gmail.com');
  console.log('Port:', process.env.SMTP_PORT || '465');
  console.log('User:', process.env.SMTP_USER);
  console.log('From Email:', process.env.SMTP_FROM_EMAIL);
  console.log('From Name:', process.env.SMTP_FROM_NAME);
  console.log('Pass Length:', process.env.SMTP_PASS ? process.env.SMTP_PASS.length : 0);

  const cleanName = (process.env.SMTP_FROM_NAME || 'RENTIQUE').replace(/^["']|["']$/g, '').trim();
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim().replace(/\s+/g, '');
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = parseInt(process.env.SMTP_PORT || '465', 10);
  const isSsl = port === 465;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: isSsl,
    auth: {
      user,
      pass
    },
    tls: {
      rejectUnauthorized: false
    }
  });

  console.log(`Connecting to ${host}:${port} (SSL: ${isSsl})...`);

  try {
    const verified = await transporter.verify();
    console.log('✅ SMTP Connection & Authentication VERIFIED successfully:', verified);
  } catch (err) {
    console.error('❌ SMTP Verification FAILED:', err.message);
    process.exit(1);
  }

  try {
    console.log(`Sending live verification test email to ${user}...`);
    const testOtp = Math.floor(100000 + Math.random() * 900000);
    const info = await transporter.sendMail({
      from: `"${cleanName}" <${user}>`,
      to: user,
      subject: `[RENTIQUE] System Verification Test — OTP: ${testOtp}`,
      text: `Hello,\n\nYour RENTIQUE Gmail SMTP integration is active and operating with full SSL security.\n\nVerification Code: ${testOtp}\nHost: ${host}:${port}\nTime: ${new Date().toISOString()}\n\nRegards,\nRENTIQUE Operations Team`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 500px; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #b45309; margin-top: 0;">RENTIQUE LUXE</h2>
          <p>This confirms that your <strong>Gmail SMTP verification service</strong> is successfully integrated and operational.</p>
          <div style="background: #fffdf5; border: 2px dashed #eab308; padding: 16px; text-align: center; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #b45309; margin: 16px 0;">
            ${testOtp}
          </div>
          <p style="font-size: 12px; color: #64748b;">Host: <strong>${host}:${port} (SSL)</strong> | Sender: <strong>${user}</strong> | App: <strong>RENTIQUE</strong></p>
        </div>
      `
    });

    console.log('✅ Real test email dispatched successfully!');
    console.log('Message ID:', info.messageId);
    console.log('Response:', info.response);
  } catch (err) {
    console.error('❌ Failed to send test email:', err.message);
    process.exit(1);
  }

  console.log('🎉 Gmail SMTP Integration & Activation 100% Complete & Verified!');
}

testGmailSmtp();
