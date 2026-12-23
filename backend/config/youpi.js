const crypto = require('crypto');
const logger = require('../utils/logger');

const youpiApiUrl = (process.env.YOUPI_API_URL || '').trim().replace(/\/+$/, '');
const youpiMerchantId = (process.env.YOUPI_MERCHANT_ID || '').trim();
const youpiApiKey = (process.env.YOUPI_MERCHANT_API_KEY || '').trim();
const youpiWebhookSecret = process.env.YOUPI_WEBHOOK_SECRET
  ? process.env.YOUPI_WEBHOOK_SECRET.trim()
  : (process.env.JWT_SECRET
      ? crypto.createHmac('sha256', process.env.JWT_SECRET).update('youpi-webhook-secret-v1').digest('hex')
      : crypto.randomBytes(32).toString('hex'));
const youpiUpiId = (process.env.YOUPI_UPI_ID || 'rentique.luxe@okaxis').trim();
const youpiMerchantName = (process.env.YOUPI_MERCHANT_NAME || 'Rentique Luxe').trim();

const youpiSessions = new Map();

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') return true;
    return parsed.protocol === 'http:' && (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');
  } catch (_) {
    return false;
  }
}

function isExternalServerConfigured() {
  return Boolean(youpiApiUrl && youpiMerchantId && youpiApiKey && isSafeExternalUrl(youpiApiUrl));
}

function isLiveUpiConfigured() {
  return Boolean(process.env.YOUPI_UPI_ID && !process.env.YOUPI_UPI_ID.includes('your_upi'));
}

function buildUpiUri({ vpa, merchantName, transactionRef, note, amount }) {
  const cleanAmount = Number.isFinite(Number(amount)) && Number(amount) >= 0 ? Number(amount) : 0;
  const params = new URLSearchParams({
    pa: vpa,
    pn: merchantName,
    tr: transactionRef,
    tn: note,
    am: cleanAmount.toFixed(2),
    cu: 'INR'
  });
  return `upi://pay?${params.toString().replace(/\+/g, '%20')}`;
}

async function generateQrSvg(upiUri) {
  try {
    const QRCode = require('qrcode');
    return await QRCode.toString(upiUri, {
      type: 'svg',
      margin: 2,
      width: 220,
      color: { dark: '#1a1612', light: '#ffffff' }
    });
  } catch (err) {
    logger.warn(`⚠️ QRCode SVG generation fallback: ${err.message}`);
    return null;
  }
}

function signYoupiPayload(payload) {
  const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return crypto
    .createHmac('sha256', youpiWebhookSecret)
    .update(serialized)
    .digest('hex');
}

function verifyYoupiSignature(payload, receivedSignature) {
  if (!receivedSignature || typeof receivedSignature !== 'string') return false;
  const expected = signYoupiPayload(payload);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(receivedSignature.trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function _pruneYoupiSessions() {
  const now = Date.now();
  for (const [k, s] of youpiSessions.entries()) {
    if (s.expiresAt && new Date(s.expiresAt).getTime() < now) {
      youpiSessions.delete(k);
    }
  }
  while (youpiSessions.size >= 2000) {
    const oldestKey = youpiSessions.keys().next().value;
    if (!oldestKey) break;
    youpiSessions.delete(oldestKey);
  }
}

function _safeSvgMarkup(rawSvg) {
  if (typeof rawSvg !== 'string') return null;
  if (/<script|on\w+\s*=|javascript:|<foreignObject/i.test(rawSvg)) return null;
  return rawSvg.trim().startsWith('<svg') ? rawSvg : null;
}

async function createYoupiSession({ amount = 0, quotationNumber, customerEmail = '', userId = null, paymentOption, isDemo = false }) {
  const sessionId = `ypi_${crypto.randomBytes(6).toString('hex')}`;
  const transactionRef = `YPI${Date.now().toString().slice(-8)}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const idempotencyKey = `idem_${crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(8).toString('hex')}`;
  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
    const err = new Error('Payment amount must be a non-negative finite number.');
    err.statusCode = 400;
    err.code = 'INVALID_AMOUNT';
    throw err;
  }
  const cleanAmount = Number(parsedAmount.toFixed(2));
  const demoSession = Boolean(isDemo && cleanAmount === 0) || cleanAmount === 0;
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  if (!demoSession && isExternalServerConfigured()) {
    try {
      const resp = await fetch(`${youpiApiUrl}/api/v1/sessions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-merchant-id': youpiMerchantId,
          'x-api-key': youpiApiKey,
          'Idempotency-Key': idempotencyKey
        },
        body: JSON.stringify({
          amount: cleanAmount,
          currency: 'INR',
          orderRef: quotationNumber,
          customerEmail,
          metadata: { paymentOption, gateway: 'YouPI-PG' }
        }),
        signal: AbortSignal.timeout(8000)
      });

      if (resp.ok) {
        const data = await resp.json();
        const upiUri = data.upiUri || buildUpiUri({
          vpa: data.vpa || youpiUpiId,
          merchantName: youpiMerchantName,
          transactionRef: data.transactionRef || transactionRef,
          note: `Rentique ${quotationNumber}`,
          amount: cleanAmount
        });
        const qrSvg = _safeSvgMarkup(data.qrSvg) || await generateQrSvg(upiUri);
        const session = {
          sessionId: data.sessionId || sessionId,
          transactionRef: data.transactionRef || transactionRef,
          idempotencyKey,
          mode: 'YOUPI_SERVER',
          isDemo: false,
          status: data.status || 'PENDING_UPI',
          amount: cleanAmount,
          amountInPaise: Math.round(cleanAmount * 100),
          currency: 'INR',
          vpa: data.vpa || youpiUpiId,
          upiUri,
          qrSvg,
          quotationNumber,
          paymentOption,
          customerEmail: String(customerEmail || '').trim().toLowerCase(),
          userId: userId ? String(userId) : null,
          checkoutUrl: data.checkoutUrl || null,
          expiresAt: expiresAt.toISOString(),
          utr: null
        };
        _pruneYoupiSessions();
        youpiSessions.set(session.sessionId, session);
        return session;
      }
      logger.warn(`⚠️ External YouPI-PG server returned HTTP ${resp.status}; falling back to local YouPI-PG UPI engine.`);
    } catch (err) {
      logger.warn(`⚠️ External YouPI-PG server unreachable (${err.message}); using local YouPI-PG UPI engine.`);
    }
  }

  const upiUri = buildUpiUri({
    vpa: youpiUpiId,
    merchantName: youpiMerchantName,
    transactionRef,
    note: `Rentique ${quotationNumber}`,
    amount: cleanAmount
  });
  const qrSvg = await generateQrSvg(upiUri);

  const mode = 'DIRECT_UPI';

  const session = {
    sessionId,
    transactionRef,
    idempotencyKey,
    mode,
    isDemo: demoSession,
    status: 'PENDING_UPI',
    amount: cleanAmount,
    amountInPaise: Math.round(cleanAmount * 100),
    currency: 'INR',
    vpa: youpiUpiId,
    upiUri,
    qrSvg,
    quotationNumber,
    paymentOption,
    customerEmail: String(customerEmail || '').trim().toLowerCase(),
    userId: userId ? String(userId) : null,
    expiresAt: expiresAt.toISOString(),
    utr: null
  };

  _pruneYoupiSessions();
  youpiSessions.set(sessionId, session);
  logger.info(`🪙 [YouPI-PG] Session created: ${sessionId} | ₹${cleanAmount} | VPA: ${youpiUpiId} | Mode: ${session.mode}`);
  return session;
}

function getYoupiSession(sessionId) {
  return youpiSessions.get(sessionId) || null;
}

function markYoupiObserved(sessionId, { utr, event = 'OBSERVED_SUCCESS' }) {
  const session = youpiSessions.get(sessionId);
  if (!session) return null;
  if (session.status === 'CAPTURED') return session;
  session.status = event;
  if (utr) session.utr = String(utr).trim();
  session.observedAt = new Date().toISOString();
  return session;
}

function markYoupiCaptured(sessionId, { utr }) {
  const session = youpiSessions.get(sessionId);
  if (!session) return null;
  session.status = 'CAPTURED';
  session.utr = String(utr).trim();
  session.capturedAt = new Date().toISOString();
  return session;
}

module.exports = {
  createYoupiSession,
  getYoupiSession,
  markYoupiObserved,
  markYoupiCaptured,
  signYoupiPayload,
  verifyYoupiSignature,
  isExternalServerConfigured,
  isLiveUpiConfigured,
  getYoupiConfig: () => ({
    enabled: true,
    mode: isExternalServerConfigured() ? 'YOUPI_SERVER' : (isLiveUpiConfigured() ? 'DIRECT_UPI' : 'YOUPI_SANDBOX'),
    demoZeroSupported: true,
    vpa: youpiUpiId,
    merchantName: youpiMerchantName,
    hasExternalServer: isExternalServerConfigured()
  })
};
