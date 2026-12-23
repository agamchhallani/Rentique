const Product = require('../models/Product');
const { SEED_PRODUCTS } = require('../seed/seedData');

const PUBLIC_PAGES = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/products', changefreq: 'daily', priority: '0.9' },
  { path: '/categories', changefreq: 'weekly', priority: '0.9' },
  { path: '/occasions', changefreq: 'weekly', priority: '0.8' },
  { path: '/pricing', changefreq: 'weekly', priority: '0.8' },
  { path: '/basket-builder', changefreq: 'weekly', priority: '0.8' },
  { path: '/checklist', changefreq: 'weekly', priority: '0.7' },
  { path: '/group-planner', changefreq: 'weekly', priority: '0.7' },
  { path: '/list-item', changefreq: 'monthly', priority: '0.7' },
  { path: '/terms', changefreq: 'monthly', priority: '0.4' }
];

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function buildSitemapXml(baseUrl = 'https://rentique.luxury') {
  const cleanBase = String(baseUrl).replace(/\/+$/, '');
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  let productIds = [];
  if (Product.db && Product.db.readyState === 1) {
    try {
      const docs = await Product.find({ isRentable: true }).select('_id sku').lean();
      productIds = docs.map((d) => String(d._id));
    } catch (_) {
      productIds = [];
    }
  }

  if (productIds.length === 0 && Array.isArray(SEED_PRODUCTS)) {
    productIds = SEED_PRODUCTS.map((p, idx) => String(p.id || idx + 1));
  }

  const urls = PUBLIC_PAGES.map(
    (p) => `  <url>
    <loc>${escapeXml(cleanBase + p.path)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${p.changefreq}</changefreq>
    <priority>${p.priority}</priority>
  </url>`
  );

  for (const pid of productIds) {
    urls.push(`  <url>
    <loc>${escapeXml(`${cleanBase}/product/${encodeURIComponent(pid)}`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;
}

module.exports = {
  buildSitemapXml,
  PUBLIC_PAGES
};
