const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const jwt = require('jsonwebtoken');

const app = require('../server');
const { JWT_SECRET } = require('../middleware/auth');

function invokeApp(method, url, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = new EventEmitter();
    req.method = method.toUpperCase();
    req.url = url;
    req.originalUrl = url;
    req.headers = { 'content-type': 'application/json', ...headers };
    req.body = body || {};
    req.ip = '127.0.0.1';
    req.socket = { remoteAddress: '127.0.0.1' };
    req.connection = req.socket;
    req._body = true;

    const resHeaders = {};
    const chunks = [];
    const res = new EventEmitter();
    res.statusCode = 200;
    res.locals = {};
    res.setHeader = (k, v) => { resHeaders[String(k).toLowerCase()] = v; };
    res.getHeader = (k) => resHeaders[String(k).toLowerCase()];
    res.removeHeader = (k) => { delete resHeaders[String(k).toLowerCase()]; };
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (payload) => {
      resHeaders['content-type'] = 'application/json';
      resolve({ status: res.statusCode, headers: resHeaders, data: payload });
      return res;
    };
    res.send = (payload) => {
      let parsed = payload;
      if (typeof payload === 'string') {
        try { parsed = JSON.parse(payload); } catch (e) { }
      }
      resolve({ status: res.statusCode, headers: resHeaders, data: parsed });
      return res;
    };
    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      const raw = Buffer.concat(chunks).toString('utf8');
      let parsed = raw;
      try { parsed = JSON.parse(raw); } catch (e) { }
      resolve({ status: res.statusCode, headers: resHeaders, data: parsed });
      return res;
    };
    res.write = (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      return true;
    };

    app.handle(req, res, (err) => {
      if (err) return reject(err);
      resolve({ status: res.statusCode, headers: resHeaders, data: null });
    });
  });
}

async function runTests() {

  const unauthSess = await invokeApp('POST', '/api/payments/youpi/create-session', {
    amount: 0,
    demoMode: true,
    quotationId: 'QTE-UNAUTH'
  });
  assert.strictEqual(unauthSess.status, 401, 'Unauthenticated create-session must return 401');
  assert.strictEqual(unauthSess.data.error, 'AUTH_REQUIRED');

  const unauthVerify = await invokeApp('POST', '/api/payments/youpi/verify', {
    sessionId: 'ypi_fake',
    confirmPaid: true
  });
  assert.strictEqual(unauthVerify.status, 401, 'Unauthenticated verify must return 401');
  console.log('✓ Unauthenticated purchase blocked (HTTP 401 AUTH_REQUIRED)');

  const authToken = jwt.sign(
    { userId: 'usr_test_1', email: 'buyer@rentique.com', name: 'Test Buyer', role: 'CUSTOMER' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
  const authHeader = { authorization: `Bearer ${authToken}` };

  const zeroSess = await invokeApp('POST', '/api/payments/youpi/create-session', {
    amount: 0,
    demoMode: true,
    quotationId: 'QTE-ZERO-1',
    paymentOption: 'FULL_UPFRONT'
  }, authHeader);
  assert.strictEqual(zeroSess.status, 200);
  assert.strictEqual(zeroSess.data.session.amount, 0);
  assert.strictEqual(zeroSess.data.session.mode, 'DIRECT_UPI');
  assert.ok(zeroSess.data.session.upiUri.includes('am=0.00'));
  assert.ok(!/demo/i.test(zeroSess.data.session.upiUri), 'UPI URI should not contain Demo');
  assert.ok(zeroSess.data.session.qrSvg && zeroSess.data.session.qrSvg.includes('<svg'));

  const zeroVer = await invokeApp('POST', '/api/payments/youpi/verify', {
    sessionId: zeroSess.data.session.sessionId,
    utr: '',
    confirmPaid: true,
    demoMode: true,
    paymentOption: 'FULL_UPFRONT',
    customerName: 'Test Buyer',
    customerEmail: 'buyer@rentique.com'
  }, authHeader);
  assert.strictEqual(zeroVer.status, 200);
  assert.strictEqual(zeroVer.data.success, true);
  assert.strictEqual(zeroVer.data.order.amountPaid, 0);
  assert.strictEqual(zeroVer.data.order.paymentGateway, 'YouPI-PG Direct UPI');
  console.log('✓ Authenticated ₹0 YouPI session & confirmation OK:', zeroVer.data.order.id);

  const fullSess = await invokeApp('POST', '/api/payments/youpi/create-session', {
    amount: 14450,
    demoMode: false,
    quotationId: 'QTE-FULL-1',
    paymentOption: 'FULL_UPFRONT',
    quotation: {
      quotationId: 'QTE-FULL-1',
      subtotal: 10500,
      segmentDiscount: 1050,
      securityDeposit: 5000,
      totalPayable: 14450
    }
  }, authHeader);
  assert.strictEqual(fullSess.status, 200);
  assert.strictEqual(fullSess.data.session.amount, 14450);

  const fullVer = await invokeApp('POST', '/api/payments/youpi/verify', {
    sessionId: fullSess.data.session.sessionId,
    utr: '',
    confirmPaid: true,
    demoMode: false,
    quotationId: 'QTE-FULL-1',
    paymentOption: 'FULL_UPFRONT',
    customerName: 'Test Buyer',
    customerEmail: 'buyer@rentique.com',
    quotation: {
      quotationId: 'QTE-FULL-1',
      subtotal: 10500,
      segmentDiscount: 1050,
      securityDeposit: 5000,
      totalPayable: 14450
    }
  }, authHeader);
  assert.strictEqual(fullVer.status, 200);
  assert.strictEqual(fullVer.data.success, true);
  assert.strictEqual(fullVer.data.order.amountPaid, 14450);
  console.log('✓ Authenticated full-amount (₹14,450) YouPI confirmation OK:', fullVer.data.order.id);

  const replayVer = await invokeApp('POST', '/api/payments/youpi/verify', {
    sessionId: fullSess.data.session.sessionId,
    confirmPaid: true,
    demoMode: false,
    quotationId: 'QTE-FULL-1',
    paymentOption: 'FULL_UPFRONT',
    quotation: { quotationId: 'QTE-FULL-1', subtotal: 10500, segmentDiscount: 1050, securityDeposit: 5000, totalPayable: 14450 }
  }, authHeader);
  assert.strictEqual(replayVer.status, 409, 'Replaying a captured session must return 409 ALREADY_CAPTURED');
  console.log('✓ Captured YouPI session replay blocked (HTTP 409)');

  // Verify unauthenticated & CUSTOMER callers are strictly blocked on /api/admin/*
  for (const ep of ['/api/admin/operations', '/api/admin/stats', '/api/admin/inventory', '/api/admin/reports']) {
    const unauthAdmin = await invokeApp('GET', ep);
    assert.strictEqual(unauthAdmin.status, 401, `Unauthenticated ${ep} must return 401`);
    const custAdmin = await invokeApp('GET', ep, null, authHeader);
    assert.strictEqual(custAdmin.status, 403, `CUSTOMER ${ep} must return 403`);
  }
  console.log('✓ Admin routes reject unauthenticated (401) and CUSTOMER (403)');

  const ownerToken = jwt.sign(
    { userId: 'usr_owner_1', email: 'owner@rentique.com', name: 'Owner', role: 'OWNER' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
  const ownerHeader = { authorization: `Bearer ${ownerToken}` };

  const ops = await invokeApp('GET', '/api/admin/operations', null, ownerHeader);
  assert.strictEqual(ops.status, 200);
  assert.ok(Array.isArray(ops.data.orders) && ops.data.orders.length >= 2, 'Operations Hub must contain live purchased orders');
  assert.ok(ops.data.orders.some(o => o.orderNumber === fullVer.data.order.orderNumber && o.operationalStage === 'RESERVED'));

  const stats = await invokeApp('GET', '/api/admin/stats', null, ownerHeader);
  assert.strictEqual(stats.status, 200);
  assert.ok(stats.data.totalRevenue >= 14450, 'Admin stats revenue must include new order');
  assert.ok(stats.data.activeRentals >= 2, 'Admin stats activeRentals must include new orders');

  const inv = await invokeApp('GET', '/api/admin/inventory', null, ownerHeader);
  assert.strictEqual(inv.status, 200);
  assert.ok(inv.data.summary.reservedUnits >= 1, 'Admin inventory reservedUnits must update immediately');

  const reports = await invokeApp('GET', '/api/admin/reports', null, ownerHeader);
  assert.strictEqual(reports.status, 200);
  assert.ok(reports.data.kpis.totalBookings >= 2);
  console.log('✓ Owner Portal APIs (operations, stats, inventory, reports) updated immediately!');

  // Verify admin validation rejects bad inputs for authorized OWNER caller
  const badProd = await invokeApp('POST', '/api/admin/inventory/products', { name: 'Bad', dailyRate: -10, stockCount: 1 }, ownerHeader);
  assert.strictEqual(badProd.status, 400);
  const badStatus = await invokeApp('PUT', '/api/admin/inventory/units/UNIT-1/status', { status: 'HACKED' }, ownerHeader);
  assert.strictEqual(badStatus.status, 400);
  const badPl = await invokeApp('POST', '/api/admin/pricelists', { name: 'Evil', discountPercent: 150 }, ownerHeader);
  assert.strictEqual(badPl.status, 400);
  const badDmg = await invokeApp('POST', '/api/admin/operations/return/not_a_valid_id', { damageFee: -50 }, ownerHeader);
  assert.strictEqual(badDmg.status, 400);
  const badRule = await invokeApp('POST', '/api/admin/rules', { name: 'Bad', type: 'UNLIMITED', value: 10 }, ownerHeader);
  assert.strictEqual(badRule.status, 400);
  const nonObjOps = await invokeApp('POST', '/api/admin/operations/return/not_a_valid_object_id', { damageFee: 0 }, ownerHeader);
  assert.strictEqual(nonObjOps.status, 404);
  console.log('✓ Authorized admin input validation checks passed!');

  // Verify free balance settlement waiver is blocked without verified payment session
  const depSess = await invokeApp('POST', '/api/payments/youpi/create-session', {
    amount: 5000,
    demoMode: false,
    quotationId: 'QTE-DEP-1',
    paymentOption: 'DEPOSIT_ESCROW',
    quotation: { quotationId: 'QTE-DEP-1', subtotal: 10500, segmentDiscount: 1050, securityDeposit: 5000, totalPayable: 14450 }
  }, authHeader);
  assert.strictEqual(depSess.status, 200);
  const depVer = await invokeApp('POST', '/api/payments/youpi/verify', {
    sessionId: depSess.data.session.sessionId,
    confirmPaid: true,
    paymentOption: 'DEPOSIT_ESCROW',
    customerName: 'Test Buyer',
    customerEmail: 'buyer@rentique.com',
    quotation: { quotationId: 'QTE-DEP-1', subtotal: 10500, segmentDiscount: 1050, securityDeposit: 5000, totalPayable: 14450 }
  }, authHeader);
  assert.strictEqual(depVer.status, 200);
  const freeWaive = await invokeApp('POST', `/api/customer/rentals/${depVer.data.order.id}/pay-balance`, {}, authHeader);
  assert.strictEqual(freeWaive.status, 400, 'Free balance waiver without verified payment session must return 400');
  assert.strictEqual(freeWaive.data.error, 'PAYMENT_VERIFICATION_REQUIRED');
  console.log('✓ Free balance waiver blocked (HTTP 400 PAYMENT_VERIFICATION_REQUIRED)');

  const html = fs.readFileSync(path.resolve(__dirname, '../../frontend/html/booking/checkout.html'), 'utf8');
  const js = fs.readFileSync(path.resolve(__dirname, '../../frontend/js/booking/checkout.js'), 'utf8');
  const dashJs = fs.readFileSync(path.resolve(__dirname, '../../frontend/js/owner/dashboard.js'), 'utf8');
  const aiJs = fs.readFileSync(path.resolve(__dirname, '../../frontend/js/core/ai-copilot.js'), 'utf8');
  const prodJs = fs.readFileSync(path.resolve(__dirname, '../../frontend/js/product/product.js'), 'utf8');
  for (const id of ['zero-pay-toggle', 'bk-zero-waiver-row', 'bk-zero-waiver-val', 'youpi-modal-badge', 'btn-youpi-confirm-paid', 'youpi-qr-container', 'youpi-intent-link']) {
    assert.ok(html.includes(`id="${id}"`), `Missing #${id} in checkout.html`);
    assert.ok(js.includes(id), `Missing ${id} reference in checkout.js`);
  }
  assert.ok(js.includes('rentique_owner_sync'));
  assert.ok(dashJs.includes('rentique_owner_sync'));
  assert.ok(aiJs.includes('Please log in first to buy'));
  assert.ok(prodJs.includes('Please log in first to buy'));
  new Function(js);
  new Function(dashJs);
  new Function(aiJs);
  new Function(prodJs);
  console.log('✓ Frontend auth guards, Owner Portal live sync & syntax OK');

  console.log('\nALL AUTH GUARD + OWNER PORTAL + YOUPI CHECKS PASSED.');
}

runTests().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
