const express = require('express');
const fs = require('fs');
const path = require('path');
const { buildSitemapXml } = require('../services/seoService');

function createPageRoutes(frontendPath) {
  const router = express.Router();

  router.get('/robots.txt', (req, res) => {
    const robotsFile = path.join(frontendPath, 'robots.txt');
    if (fs.existsSync(robotsFile)) {
      res.type('text/plain');
      return res.sendFile(robotsFile);
    }
    res.type('text/plain').send('User-agent: *\nAllow: /\nSitemap: /sitemap.xml\n');
  });

function resolveSafeOrigin(req) {
  if (process.env.PUBLIC_SITE_URL) return String(process.env.PUBLIC_SITE_URL).replace(/\/+$/, '');
  const rawHost = String(req.get('host') || '').trim().toLowerCase();
  const allowedHosts = new Set(['localhost:5000', '127.0.0.1:5000', 'localhost:3000', '127.0.0.1:3000', 'rentique.in', 'www.rentique.in']);
  if (process.env.FRONTEND_URL) {
    try { allowedHosts.add(new URL(process.env.FRONTEND_URL).host.toLowerCase()); } catch (_) {}
  }
  if (allowedHosts.has(rawHost)) return `${req.protocol}://${rawHost}`;
  return `http://127.0.0.1:${process.env.PORT || 5000}`;
}

  router.get('/sitemap.xml', async (req, res) => {
    try {
      const origin = resolveSafeOrigin(req);
      const xml = await buildSitemapXml(origin);
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.send(xml);
    } catch (err) {
      const fallback = path.join(frontendPath, 'sitemap.xml');
      if (fs.existsSync(fallback)) return res.sendFile(fallback);
      return res.status(500).send('Unable to generate sitemap');
    }
  });

  const servePage = (pageName) => (req, res) => {
    const file = path.join(frontendPath, pageName);
    if (fs.existsSync(file)) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      return res.sendFile(file);
    }
    return res.status(404).send(`Page ${pageName} not found.`);
  };

  const pageMap = [
    ['/', 'html/catalog/index.html'],
    ['/index.html', 'html/catalog/index.html'],
    ['/products', 'html/catalog/products.html'],
    ['/products.html', 'html/catalog/products.html'],
    ['/product', 'html/catalog/products.html'],
    ['/product/:id', 'html/catalog/product.html'],
    ['/product.html', 'html/catalog/product.html'],
    ['/categories', 'html/catalog/categories.html'],
    ['/categories.html', 'html/catalog/categories.html'],
    ['/occasions', 'html/catalog/occasions.html'],
    ['/occasions.html', 'html/catalog/occasions.html'],
    ['/checklist', 'html/planning/checklist.html'],
    ['/checklist.html', 'html/planning/checklist.html'],
    ['/reminders', 'html/planning/reminders.html'],
    ['/reminders.html', 'html/planning/reminders.html'],
    ['/group-planner', 'html/planning/group-planner.html'],
    ['/group-planner.html', 'html/planning/group-planner.html'],
    ['/wishlist', 'html/planning/wishlist.html'],
    ['/wishlist.html', 'html/planning/wishlist.html'],
    ['/notifications', 'html/planning/notifications.html'],
    ['/notifications.html', 'html/planning/notifications.html'],
    ['/list-item', 'html/owner/list-item.html'],
    ['/list-item.html', 'html/owner/list-item.html'],
    ['/basket-builder', 'html/booking/basket-builder.html'],
    ['/basket-builder.html', 'html/booking/basket-builder.html'],
    ['/demand-radar', 'html/owner/demand-radar.html'],
    ['/demand-radar.html', 'html/owner/demand-radar.html'],
    ['/pricing', 'html/catalog/pricing.html'],
    ['/pricing.html', 'html/catalog/pricing.html'],
    ['/checkout', 'html/booking/checkout.html'],
    ['/checkout.html', 'html/booking/checkout.html'],
    ['/checkout/:quoteId', 'html/booking/checkout.html'],
    ['/dashboard', 'html/owner/dashboard.html'],
    ['/dashboard.html', 'html/owner/dashboard.html'],
    ['/my-rentals', 'html/booking/my-rentals.html'],
    ['/my-rentals.html', 'html/booking/my-rentals.html'],
    ['/login', 'html/auth/login.html'],
    ['/login.html', 'html/auth/login.html'],
    ['/signup', 'html/auth/signup.html'],
    ['/signup.html', 'html/auth/signup.html'],
    ['/register', 'html/auth/signup.html'],
    ['/terms', 'html/booking/terms.html'],
    ['/terms.html', 'html/booking/terms.html'],
    ['/terms-and-conditions', 'html/booking/terms.html'],
    ['/admin', 'html/owner/admin.html'],
    ['/admin.html', 'html/owner/admin.html'],
    ['/admin/inventory', 'html/owner/admin-inventory.html'],
    ['/admin-inventory.html', 'html/owner/admin-inventory.html'],
    ['/admin/operations', 'html/owner/admin-operations.html'],
    ['/admin-operations.html', 'html/owner/admin-operations.html'],
    ['/admin/pricelists', 'html/owner/admin-pricelists.html'],
    ['/admin-pricelists.html', 'html/owner/admin-pricelists.html'],
    ['/admin/reports', 'html/owner/admin-reports.html'],
    ['/admin-reports.html', 'html/owner/admin-reports.html']
  ];

  router.get('/admin', (req, res) => res.redirect('/admin/inventory'));
  for (const [routePath, htmlFile] of pageMap) {
    router.get(routePath, servePage(htmlFile));
  }

  return router;
}

module.exports = createPageRoutes;
