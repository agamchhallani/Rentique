const nodemailer = require('nodemailer');
const logger = require('../utils/logger');

function createTransporter() {
  const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
  const smtpPort = parseInt(process.env.SMTP_PORT || '465', 10);
  const smtpUser = (process.env.SMTP_USER || process.env.SMTP_FROM_EMAIL || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim().replace(/\s+/g, '');

  if (smtpUser && smtpPass && !smtpUser.includes('your_smtp')) {
    try {
      const isSsl = smtpPort === 465;
      const transportOptions = {
        host: smtpHost,
        port: smtpPort,
        secure: isSsl,
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
        auth: {
          user: smtpUser,
          pass: smtpPass
        },
        tls: {
          rejectUnauthorized: (process.env.NODE_ENV !== 'production' && process.env.SMTP_ALLOW_SELF_SIGNED === 'true') ? false : true
        }
      };

      const trans = nodemailer.createTransport(transportOptions);
      logger.info(`✅ Nodemailer SMTP transporter configured (${smtpHost}:${smtpPort} [SSL:${isSsl}] for ${smtpUser})`);
      return trans;
    } catch (err) {
      logger.warn('⚠️ SMTP Transporter initialization failed:', err.message);
    }
  }

  logger.warn('⚠️ SMTP credentials (SMTP_USER/SMTP_PASS) not fully configured in .env.');
  logger.warn('👉 Emails will be logged to server console (Simulated Delivery).');

  return {
    sendMail: async (mailOptions) => {
      logger.info('📧 [SIMULATED EMAIL DISPATCH - CONSOLE FALLBACK]');
      logger.info(`To: ${mailOptions.to}`);
      logger.info(`Subject: ${mailOptions.subject}`);
      logger.info(`Preview: ${mailOptions.text || mailOptions.html?.substring(0, 100)}...`);
      return { messageId: `mock_${Date.now()}@rentflow.local`, response: '250 OK Simulated' };
    }
  };
}

let activeTransporter = createTransporter();

module.exports = {
  get transporter() {
    return activeTransporter;
  },
  reloadTransporter() {
    activeTransporter = createTransporter();
    return activeTransporter;
  },
  fromEmail: (process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || 'support@rentique.luxury').trim(),
  fromName: (process.env.SMTP_FROM_NAME || 'RENTIQUE').replace(/^["']|["']$/g, '').trim()
};
