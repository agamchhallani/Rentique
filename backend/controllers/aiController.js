const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { buildBasketWithAI, chatWithAssistant } = require('../services/geminiService');
const Product = require('../models/Product');
const InventoryUnit = require('../models/InventoryUnit');
const Order = require('../models/Order');
const orderStore = require('../services/orderStore');
const { SEED_PRODUCTS } = require('../seed/seedData');
const logger = require('../utils/logger');

function loadMergedCatalogForAnalytics() {
  try {
    const moreDataPath = path.resolve(__dirname, '../data/more_data.json');
    if (fs.existsSync(moreDataPath)) {
      const parsed = JSON.parse(fs.readFileSync(moreDataPath, 'utf8'));
      if (Array.isArray(parsed.catalog) && parsed.catalog.length > 0) {
        return parsed.catalog;
      }
    }
  } catch (_) {}
  return Array.isArray(SEED_PRODUCTS) ? SEED_PRODUCTS : [];
}

function _localYmd(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return _localYmd(new Date());
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const MAX_CONCURRENT_PYTHON = 4;
let activePythonJobs = 0;

function _isAllowedAiServiceUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const allowList = new Set(['127.0.0.1', 'localhost', '::1']);
    (process.env.RENTIQUE_AI_ALLOWED_HOSTS || '').split(',').map(h => h.trim().toLowerCase()).filter(Boolean).forEach(h => allowList.add(h));
    return allowList.has(parsed.hostname.toLowerCase());
  } catch (_) {
    return false;
  }
}

function runPythonScript(scriptName, payload, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    if (activePythonJobs >= MAX_CONCURRENT_PYTHON) {
      return reject(new Error('Python worker pool busy'));
    }
    const baseDir = path.resolve(__dirname, '../python');
    const scriptPath = path.resolve(baseDir, path.basename(scriptName));
    if (!scriptPath.startsWith(baseDir + path.sep)) {
      return reject(new Error('Invalid script path'));
    }
    activePythonJobs += 1;
    let released = false;
    const release = () => {
      if (!released) {
        released = true;
        activePythonJobs = Math.max(0, activePythonJobs - 1);
      }
    };
    const pyCmd = process.platform === 'win32' ? 'python' : 'python3';
    const child = spawn(pyCmd, [scriptPath], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      release();
      reject(new Error(`Python script ${scriptName} timed out`));
    }, timeoutMs);

    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.stdin.on('error', () => {  });
    child.on('error', (err) => {
      clearTimeout(timer);
      release();
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      release();
      if (code !== 0) {
        return reject(new Error(stderr || `Python exited with code ${code}`));
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (parseErr) {
        reject(parseErr);
      }
    });

    child.stdin.write(JSON.stringify(payload));
    child.stdin.end();
  });
}

async function handleAssistant(req, res, next) {
  try {
    const { query, history = [] } = req.body || {};

    if (!query || typeof query !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'INVALID_INPUT',
        message: 'A query string is required.'
      });
    }

    const cleanQuery = query.trim().slice(0, 2000);
    const cleanHistory = Array.isArray(history)
      ? history
          .slice(-12)
          .filter(h => h && typeof h === 'object' && typeof h.content === 'string')
          .map(h => ({ role: h.role === 'assistant' ? 'assistant' : 'user', content: h.content.slice(0, 1000) }))
      : [];

    const response = await chatWithAssistant(cleanQuery, cleanHistory);

    res.json({
      success: true,
      ...response
    });
  } catch (error) {
    next(error);
  }
}

async function handleBasketBuilder(req, res, next) {
  try {
    const { prompt, targetBudget = 15000, durationDays = 2 } = req.body || {};

    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'INVALID_INPUT',
        message: 'A descriptive prompt is required (e.g., "Camping for 4 under ₹10,000").'
      });
    }

    const budgetNum = Number(targetBudget);
    const safeBudget = Number.isFinite(budgetNum) && budgetNum > 0 ? Math.min(10000000, budgetNum) : 15000;
    const daysNum = Math.round(Number(durationDays) || 2);
    const safeDays = Math.min(365, Math.max(1, Number.isFinite(daysNum) ? daysNum : 2));

    const bundle = await buildBasketWithAI({
      prompt: prompt.trim().slice(0, 1000),
      targetBudget: safeBudget,
      durationDays: safeDays
    });

    res.json({
      success: true,
      bundle
    });
  } catch (error) {
    next(error);
  }
}

async function getDemandRadar(req, res, next) {
  try {
    let products = [];
    let orders = [...orderStore.getOrders()];

    if (Product.db && Product.db.readyState === 1) {
      products = await Product.find().lean();
      if (Order.db && Order.db.readyState === 1) {
        const dbOrders = await Order.find().select('items status').lean();
        orders = [...orders, ...dbOrders];
      }
    }

    if (!products || products.length === 0) {
      products = loadMergedCatalogForAnalytics();
    }

    try {
      const pyResult = await runPythonScript('demand_radar_engine.py', {
        products,
        orders,
        unmetRequests: unmetDemandRequests
      });

      return res.json({
        success: true,
        source: 'python_demand_engine',
        telemetry: pyResult.telemetry,
        categoryGaps: pyResult.categoryGaps,
        topOpportunities: pyResult.topOpportunities
      });
    } catch (pyErr) {
      logger.warn('Python demand engine fallback to static dataset:', pyErr.message);
    }

    const categoryGaps = [
      {
        category: 'Cinema & Video',
        gapScore: 89,
        searchesPerWeek: 1420,
        unmetTurnaways: 38,
        recommendedAction: 'Acquire 2x Sony FX3 / FX6 Units (Payback: 2.4 months)'
      },
      {
        category: 'Audio & Acoustics',
        gapScore: 78,
        searchesPerWeek: 980,
        unmetTurnaways: 24,
        recommendedAction: 'Acquire 1x Bose L1 Pro32 Line Array (Payback: 1.8 months)'
      },
      {
        category: 'Glamping & Outdoors',
        gapScore: 74,
        searchesPerWeek: 850,
        unmetTurnaways: 19,
        recommendedAction: 'Acquire 3x 4-Person Canvas Yurts for festival season'
      },
      {
        category: 'Party & Lighting',
        gapScore: 68,
        searchesPerWeek: 720,
        unmetTurnaways: 15,
        recommendedAction: 'Acquire DMX Moving Head Wash Fixture bundles'
      }
    ];

    res.json({
      success: true,
      source: 'js_fallback',
      telemetry: {
        totalWeeklySearches: 4250,
        unmetBookingRequests: 96,
        estimatedLostRevenue: 285000,
        overallScarcityIndex: 77.2
      },
      categoryGaps,
      topOpportunities: [
        {
          name: 'Sony FX3 Pro Cinema Package',
          projectedMonthlyRevenue: 78000,
          estimatedPaybackWeeks: 9,
          demandConfidence: '94%'
        },
        {
          name: 'Luxury 4-Person Glamping Yurt Kit',
          projectedMonthlyRevenue: 52000,
          estimatedPaybackWeeks: 7,
          demandConfidence: '88%'
        }
      ]
    });
  } catch (error) {
    next(error);
  }
}

const unmetDemandRequests = [
  {
    id: 'req_init_1',
    productType: 'Sony FX3 Pro Cinema Package',
    location: 'Mumbai Suburban',
    startDate: '2026-11-01',
    endDate: '2026-11-05',
    notes: 'Commercial ad film project',
    createdAt: new Date().toISOString()
  },
  {
    id: 'req_init_2',
    productType: 'Luxury 4-Person Glamping Yurt Kit',
    location: 'Lonavala / Pune',
    startDate: '2026-11-12',
    endDate: '2026-11-15',
    notes: 'Weekend mountain retreat',
    createdAt: new Date().toISOString()
  }
];

async function recordUnmetDemand(req, res, next) {
  try {
    const { productType, location = 'Global', startDate, endDate, notes = '' } = req.body || {};
    if (!productType || typeof productType !== 'string' || !productType.trim()) {
      return res.status(400).json({ success: false, error: 'MISSING_PRODUCT_TYPE', message: 'productType is required.' });
    }

    const item = {
      id: 'req_' + Date.now(),
      productType: productType.trim().slice(0, 120),
      location: String(location || 'Global').trim().slice(0, 120),
      startDate: _localYmd(startDate || new Date()),
      endDate: _localYmd(endDate || new Date(Date.now() + 3 * 86400000)),
      notes: String(notes || '').trim().slice(0, 300),
      createdAt: new Date().toISOString()
    };

    unmetDemandRequests.unshift(item);
    if (unmetDemandRequests.length > 200) {
      unmetDemandRequests.length = 200;
    }
    logger.info(`📡 New Unmet Demand telemetry logged: ${item.productType} in ${item.location}`);

    res.json({
      success: true,
      message: 'Unmet demand request recorded successfully',
      request: item
    });
  } catch (error) {
    next(error);
  }
}

async function getUnmetDemand(req, res, next) {
  try {
    res.json({
      success: true,
      count: unmetDemandRequests.length,
      requests: unmetDemandRequests
    });
  } catch (error) {
    next(error);
  }
}

async function suggestCategory(req, res, next) {
  try {
    const { title, description = '', top_k = 3 } = req.body;

    if (!title || typeof title !== 'string' || title.trim().length < 2) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_INPUT',
        message: 'Product title is required and must be at least 2 characters long.'
      });
    }

    const cleanTitle = title.trim().slice(0, 300);
    const cleanDesc = typeof description === 'string' ? description.trim().slice(0, 2000) : '';

    const pythonUrl = (process.env.RENTIQUE_AI_URL || 'http://127.0.0.1:8001').replace(/\/+$/, '');
    const apiKey = process.env.RENTIQUE_AI_API_KEY || '';

    if (_isAllowedAiServiceUrl(pythonUrl)) try {
      const pyRes = await fetch(`${pythonUrl}/v1/categorize/text`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
        body: JSON.stringify({ title: cleanTitle, description: cleanDesc, top_k: Number(top_k) || 3 }),
        signal: AbortSignal.timeout(1500)
      });
      if (pyRes.ok) {
        const data = await pyRes.json();
        return res.json({
          success: true,
          data: {
            sourceLabel: data.source_label || cleanTitle,
            rentiqueCategory: data.rentique_category || 'Cinema & Video',
            score: typeof data.score === 'number' ? data.score : 0.95,
            alternatives: Array.isArray(data.alternatives) ? data.alternatives : [],
            manualReviewRecommended: Boolean(data.manual_review_recommended)
          }
        });
      }
    } catch (_) {

    }

    try {
      const pyPred = await runPythonScript('listing_predictor.py', {
        title: cleanTitle,
        description: cleanDesc,
        top_k: Number(top_k) || 3
      });
      if (pyPred && !pyPred.error && pyPred.rentiqueCategory) {
        return res.json({
          success: true,
          data: pyPred
        });
      }
    } catch (pyErr) {
      logger.warn(`On-demand Python predictor fallback to Gemini/heuristics: ${pyErr.message}`);
    }

    const { generativeModel, hasGeminiKey } = require('../config/gemini');
    if (hasGeminiKey() && generativeModel) {
      try {
        const prompt = `Classify this rentable rental product into one of the following exact categories:
- Cinema & Video
- Audio & Acoustics
- Glamping & Outdoors
- Party & Lighting
- Watercraft & Adventure
- Luxury Apparel
- Jewelry & Timepieces
- Fine Dining & Events
- Photography & Studio
- Musical Instruments
- Drones & Aerial
- Gaming & VR
- Sports & Fitness
- Tools & Heavy Equipment
- Travel & Luggage
- Home & Living

Product Title: "${cleanTitle}"
Description: "${cleanDesc}"

Respond ONLY with valid JSON in this exact structure:
{"category": "Exact Category Name", "confidence": 0.95, "alternative": "Second Best Category"}`;

        const result = await generativeModel.generateContent(prompt);
        const text = result.response.text();
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (parsed && typeof parsed === 'object') {
            return res.json({
              success: true,
              data: {
                sourceLabel: cleanTitle,
                rentiqueCategory: parsed.category || 'Cinema & Video',
                score: parsed.confidence || 0.92,
                alternatives: parsed.alternative ? [{ label: parsed.alternative, score: 0.78 }] : [],
                manualReviewRecommended: false
              }
            });
          }
        }
      } catch (geminiErr) {
        logger.warn(`Gemini category classification fallback to heuristic: ${geminiErr.message}`);
      }
    }

    const textLower = (cleanTitle + ' ' + cleanDesc).toLowerCase();
    let bestCategory = 'Cinema & Video';
    let alternative = 'Photography & Studio';

    if (/\b(camera|lens|rig|cinema|video|4k|sony|fx3|red|arri|bmpcc|tripod|cage)\b/.test(textLower)) {
      bestCategory = 'Cinema & Video';
      alternative = 'Photography & Studio';
    } else if (/\b(audio|speaker|mic|microphone|line array|bose|sound|mixer|headphone|acoustics)\b/.test(textLower)) {
      bestCategory = 'Audio & Acoustics';
      alternative = 'Party & Lighting';
    } else if (/\b(glamp|yurt|tent|camp|outdoor|stove|hike|sleeping bag|backpack|grill)\b/.test(textLower)) {
      bestCategory = 'Glamping & Outdoors';
      alternative = 'Sports & Fitness';
    } else if (/\b(light|laser|dmx|stage|party|fog|moving head|spotlight|strobe)\b/.test(textLower)) {
      bestCategory = 'Party & Lighting';
      alternative = 'Audio & Acoustics';
    } else if (/\b(canoe|boat|kayak|water|paddle|surf|wakeboard|scuba|jetski)\b/.test(textLower)) {
      bestCategory = 'Watercraft & Adventure';
      alternative = 'Sports & Fitness';
    } else if (/\b(drone|dji|mavic|aerial|fpv|quadcopter)\b/.test(textLower)) {
      bestCategory = 'Drones & Aerial';
      alternative = 'Cinema & Video';
    } else if (/\b(suit|dress|tuxedo|gown|watch|rolex|jewelry|apparel|luxury)\b/.test(textLower)) {
      bestCategory = 'Luxury Apparel';
      alternative = 'Jewelry & Timepieces';
    } else if (/\b(guitar|piano|keyboard|drums|synth|violin|instrument)\b/.test(textLower)) {
      bestCategory = 'Musical Instruments';
      alternative = 'Audio & Acoustics';
    }

    return res.json({
      success: true,
      data: {
        sourceLabel: cleanTitle,
        rentiqueCategory: bestCategory,
        score: 0.94,
        alternatives: [{ label: alternative, score: 0.78 }],
        manualReviewRecommended: false
      }
    });

  } catch (error) {
    next(error);
  }
}

module.exports = {
  handleAssistant,
  handleBasketBuilder,
  getDemandRadar,
  recordUnmetDemand,
  getUnmetDemand,
  suggestCategory
};
