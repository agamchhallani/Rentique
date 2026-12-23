const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

const vaultEnvPath = path.resolve(__dirname, '../../API_KEYS_VAULT/.env');
const localEnvPath = path.resolve(__dirname, '.env');
if (fs.existsSync(vaultEnvPath)) dotenv.config({ path: vaultEnvPath });
dotenv.config({ path: localEnvPath });

const { connectDB } = require('./config/db');
const { initSchedulers } = require('./jobs/scheduler');
const logger = require('./utils/logger');

const { generalLimiter } = require('./middleware/rateLimiter');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const { mongoSanitizeMiddleware } = require('./middleware/mongoGuard');

const healthRoutes = require('./routes/healthRoutes');
const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const pricingRoutes = require('./routes/pricingRoutes');
const quotationRoutes = require('./routes/quotationRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const orderRoutes = require('./routes/orderRoutes');
const operationsRoutes = require('./routes/operationsRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const reportRoutes = require('./routes/reportRoutes');
const aiRoutes = require('./routes/aiRoutes');
const createPageRoutes = require('./routes/pageRoutes');
const { buildSitemapXml } = require('./services/seoService');
const { buildMinifiedAssets } = require('./services/assetMinifier');

process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception caught:', err.message);
});
process.on('unhandledRejection', (reason) => {
  logger.warn('Unhandled Rejection caught:', reason?.message || reason);
});

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 5000;

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com', 'https://apis.google.com', 'https://cdn.jsdelivr.net', 'https://cdn.tailwindcss.com', 'https://unpkg.com'],
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      connectSrc: ["'self'", 'https://accounts.google.com', 'https://oauth2.googleapis.com', 'http://localhost:*', 'http://127.0.0.1:*'],
      frameSrc: ["'self'", 'https://accounts.google.com'],
      frameAncestors: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: null
    }
  },
  crossOriginResourcePolicy: false,
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  frameguard: { action: 'sameorigin' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
}));

app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    if (process.env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
      return callback(null, true);
    }
    const corsErr = new Error('CORS origin not allowed');
    corsErr.statusCode = 403;
    corsErr.code = 'CORS_ORIGIN_DENIED';
    return callback(corsErr);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(mongoSanitizeMiddleware);
app.use('/api', generalLimiter);

app.use('/api', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api', productRoutes);
app.use('/api', pricingRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api', orderRoutes);
app.use('/api/admin/operations', operationsRoutes);
app.use('/api/admin/inventory', inventoryRoutes);
app.use('/api/admin/reports', reportRoutes);
app.use('/api', aiRoutes);

let frontendPath = path.resolve(__dirname, '../frontend');
if (!fs.existsSync(frontendPath)) {
  frontendPath = path.resolve(__dirname, '../../frontend');
}
logger.info(`🔗 Connected Frontend Path: ${frontendPath}`);

function resolveSafeSitemapOrigin(req) {
  if (process.env.PUBLIC_SITE_URL) return String(process.env.PUBLIC_SITE_URL).replace(/\/+$/, '');
  const rawHost = String(req.get('host') || '').trim().toLowerCase();
  const allowedHosts = new Set(['localhost:5000', '127.0.0.1:5000', 'localhost:3000', '127.0.0.1:3000', 'rentique.in', 'www.rentique.in']);
  if (process.env.FRONTEND_URL) {
    try { allowedHosts.add(new URL(process.env.FRONTEND_URL).host.toLowerCase()); } catch (_) {}
  }
  if (allowedHosts.has(rawHost)) return `${req.protocol}://${rawHost}`;
  return `http://127.0.0.1:${process.env.PORT || 5000}`;
}

app.get('/sitemap.xml', async (req, res) => {
  try {
    const origin = resolveSafeSitemapOrigin(req);
    const xml = await buildSitemapXml(origin);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(xml);
  } catch (err) {
    return res.status(500).send('Unable to generate sitemap');
  }
});

const minAssets = buildMinifiedAssets({ frontendPath });
logger.info(`⚡ Production Minified Assets Ready: ${minAssets.cssCount} CSS + ${minAssets.jsCount} JS (${minAssets.savedPct}% smaller)`);

const noStoreHeaders = (res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
};

app.use('/css', express.static(minAssets.distCssDir, { maxAge: 0, dotfiles: 'deny', setHeaders: noStoreHeaders }));
app.use('/js', express.static(minAssets.distJsDir, { maxAge: 0, dotfiles: 'deny', setHeaders: noStoreHeaders }));
app.use((req, res, next) => {
  const reqPath = (req.path || '').toLowerCase();
  if (
    reqPath.startsWith('/rentique_ai') ||
    reqPath.startsWith('/admin/rentique_ai') ||
    reqPath.includes('/.') ||
    reqPath === '/test-rentique-suite.js' ||
    reqPath === '/main_plan.md' ||
    /^\/(package(-lock)?\.json|tsconfig\.json|.*test-.*\.js)$/i.test(reqPath) ||
    /\.(py|pyc|pyo|pt|pth|joblib|pkl|env|log|sqlite|db|md|sh|ps1|bat|ya?ml|toml|bak)$/i.test(reqPath)
  ) {
    return res.status(404).send('Not found');
  }
  return next();
});
app.use(express.static(frontendPath, { dotfiles: 'deny', setHeaders: noStoreHeaders }));
app.get(['/admin', '/admin/'], (req, res) => {
  noStoreHeaders(res);
  res.sendFile(path.join(frontendPath, 'html', 'owner', 'admin.html'));
});
app.use('/admin', express.static(frontendPath, { dotfiles: 'deny', setHeaders: noStoreHeaders }));
app.use('/css', express.static(path.join(frontendPath, 'css'), { maxAge: 0, dotfiles: 'deny', setHeaders: noStoreHeaders }));
app.use('/js', express.static(path.join(frontendPath, 'js'), { maxAge: 0, dotfiles: 'deny', setHeaders: noStoreHeaders }));
app.use('/images', express.static(path.join(frontendPath, 'images'), { maxAge: '7d', dotfiles: 'deny' }));
app.use('/', createPageRoutes(frontendPath));

app.all('/api/*', notFoundHandler);
app.use(errorHandler);

async function startServer() {
  logger.info('🚀 Starting RentFlow Master Unified Backend Engine...');
  await connectDB();

  try {
    initSchedulers();
  } catch (err) {
    logger.warn(`⚠️ Schedulers init warning: ${err.message}`);
  }

  const server = app.listen(PORT, () => {
    logger.info(`✨ RentFlow Live Server is active and listening on port ${PORT}`);
    logger.info(`🌐 Storefront: http://localhost:${PORT}`);
    logger.info(`📊 Admin Portal: http://localhost:${PORT}/admin/inventory`);
    logger.info(`📡 Health Check URL: http://localhost:${PORT}/api/health`);
  });

  server.on('error', (err) => {
    logger.error('❌ Server HTTP listen error:', err.message);
  });

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = app;
module.exports.startServer = startServer;
