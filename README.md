# RentFlow Luxe (Rentique) — Curated Rental Platform

[![Node.js](https://img.shields.io/badge/Node.js-v18+-green.svg)](https://nodejs.org/)
[![Express.js](https://img.shields.io/badge/Express-4.x-lightgrey.svg)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-brightgreen.svg)](https://cloud.mongodb.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**RentFlow** (**Rentique Luxe**) is a full-stack rental platform for high-value assets across cinema rigs, audio arrays, glamping equipment, furniture, apparel, events, and watercraft. It runs as a unified Node.js + Express backend serving a modular Vanilla HTML/CSS/JS frontend, backed by MongoDB Atlas (with local fallback persistence), YouPI-PG Direct UPI checkout, Gmail SMTP Email OTP, Google Gemini AI, and Python helper engines.

> **Status Note:** This README explicitly distinguishes **Implemented** (live frontend ↔ backend wired), **Partially Connected / Fallback**, and **Planned** features so the implementation plan reflects the actual state of the codebase.

---

## Repository Structure

```text
RENTFLOW_FOR_GITPUSH/
├── frontend/
│   ├── html/
│   │   ├── auth/            # login.html, signup.html
│   │   ├── booking/         # basket-builder.html, checkout.html, my-rentals.html, terms.html
│   │   ├── catalog/         # index.html, products.html, product.html, categories.html, occasions.html, pricing.html
│   │   ├── owner/           # admin.html, admin-inventory.html, admin-operations.html, admin-pricelists.html, admin-reports.html, dashboard.html, demand-radar.html, list-item.html
│   │   └── planning/        # checklist.html, group-planner.html, notifications.html, reminders.html, wishlist.html
│   ├── css/                 # Segregated into auth/, booking/, catalog/, core/, owner/, planning/
│   ├── js/                  # Segregated into auth/, basket-builder/, booking/, catalog/, core/, home/, owner/, planning/, product/, products/
│   ├── dist/                # Auto-generated minified CSS/JS served at /css and /js (gitignored)
│   ├── images/              # Static brand images
│   ├── rentique_ai/         # Optional standalone Python Flask ML & image pipeline service
│   ├── MAIN_PLAN.md         # Original 6-phase architectural plan
│   ├── robots.txt
│   ├── sitemap.xml
│   └── test-rentique-suite.js
│
├── backend/
│   ├── config/              # appwrite.js, cloudinary.js, db.js, gemini.js, mailer.js, youpi.js
│   ├── controllers/         # ai, auth, operations, order, payment, pricing, product, quotation, report
│   ├── data/                # more_data.json (AI/catalog dataset) + runtime_state.json (gitignored hold persistence)
│   ├── jobs/                # scheduler.js, bufferReleaseJob.js, overdueFeeJob.js, returnReminderJob.js
│   ├── middleware/          # auth.js, rbac.js, mongoGuard.js, rateLimiter.js, validate.js, errorHandler.js
│   ├── models/              # DiscountRule, InventoryUnit, NotificationLog, Order, Payment, Pricelist, Product, Quotation, SystemSetting, User
│   ├── python/              # demand_radar_engine.py, listing_predictor.py, sync_terms.py, repo_audit.py
│   ├── routes/              # ai, auth, health, inventory, operations, order, page, payment, pricing, product, quotation, report
│   ├── scripts/             # minify-assets.js, test-youpi-demo.js, test-live-endpoints.js, utility checks
│   ├── seed/                # seedData.js
│   ├── services/            # assetMinifier, availabilityService, contractService, emailService, exportService, geminiService, notificationService, orderStore, pricingEngine, seoService
│   ├── utils/               # dateUtils.js, logger.js
│   └── server.js            # Unified Express server entry point (API + pages + minified assets)
│
└── .gitignore               # Blocks secrets, node_modules, dist/, runtime_state.json, ML artifacts
```

---

## Implementation Plan & Feature Connection Status

### Legend
- **Implemented:** Backend endpoint(s) and frontend UI are connected end to end.
- **Partial / Fallback:** Connected in part, uses sample/local fallback data, or requires a follow-up UI flow.
- **Planned:** Backend endpoint exists without a frontend caller, feature is currently `localStorage`/static-only, or it is deferred for future work.

### 1. Implemented Features (Live Frontend ↔ Backend Connected)

| Area | Status | What Is Connected Today |
| :--- | :--- | :--- |
| **Storefront & Live Catalog** | Implemented | `rentflow-catalog.js` and `product.js` call `GET /api/products`, `GET /api/products/:id`, and `POST /api/products/check-availability`. |
| **Authentication (Email, Password, Google)** | Implemented | `login.js`, `signup.js`, and `common.js` call `/api/auth/register`, `/api/auth/login`, `/api/auth/send-otp` (Gmail SMTP), `/api/auth/verify-otp`, `/api/auth/forgot-password`, `/api/auth/reset-password`, `/api/auth/google/config`, and `/api/auth/google` (server-side Google `tokeninfo` verification + mandatory OTP). |
| **Owner Team Access Management** | Implemented | `owner-team-access.js` calls RBAC-protected `GET/POST/DELETE /api/auth/owner/team` (`requireOwnerOrAdmin`) so logged-in owners can add/revoke `STAFF` and `STOREFRONT` partner accounts. |
| **Quotations & Persistent Demand Holds** | Implemented | `product-quotation-modal.js`, `ai-copilot.js`, and `checkout.js` call `POST /api/quotations/create` and `GET /api/quotations/:id`. Selecting a product for quotation or initiating Pay Out creates a persistent `PENDING_PAYMENT` hold in `backend/data/runtime_state.json`, immediately decrementing `availableUnits` and keeping the deal visible across refreshes and server restarts. |
| **Checkout & YouPI-PG Direct UPI** | Implemented | `checkout.js` and `ai-copilot.js` call `POST /api/payments/youpi/create-session`, `GET /api/payments/youpi/session/:sessionId`, and `POST /api/payments/youpi/verify`. Enforces auth, ownership checks, replay protection (`409 ALREADY_CAPTURED`), expiry (`410`), and demo-downgrade blocking. |
| **Owner Portal (RBAC-Protected)** | Implemented | All `/api/admin/*` routes enforce `auth` + `requireStaffOrAdmin`. Owner scripts (`admin.js`, `admin-inventory.js`, `admin-operations.js`, `admin-pricelists.js`, `admin-reports.js`, `inventory-modals.js`, `operations-modals.js`, `pricelists-modals.js`, `pricelists-calculator.js`, `list-item.js`) send Bearer tokens via `RentiqueAuthHeaders()`. Includes **Confirm Deal** (`POST /api/admin/operations/confirm/:id`), **Release Hold** (`POST /api/admin/operations/cancel/:id`), pickup/return/turnaround workflows, and authenticated CSV export (`RentiqueDownloadCsv`). |
| **AI Copilot & Direct Booking** | Implemented | `ai-copilot.js` calls `POST /api/ai/assistant` (Gemini model configured via `GEMINI_MODEL`, defaulting to `gemini-3.5-flash-lite` in `backend/config/gemini.js`, with `backend/data/more_data.json` fallback) plus direct quotation/YouPI booking inside the widget. |
| **Owner Listing Category & Price Predictor** | Implemented | `list-item-ai.js` calls `POST /api/ai/suggest-category` (optional Flask service via `RENTIQUE_AI_URL` → local `backend/python/listing_predictor.py` → Gemini → regex fallback). |
| **Security & Static Hardening** | Implemented | Helmet CSP (`object-src 'none'`, `frame-ancestors 'self'`), per-route rate limiters, MongoDB safeguards (`mongoGuard.js`), domain-separated webhook HMAC secret, SSRF host checks, CSV formula neutralization, DOM XSS escaping, and static blocking of internal/test/config files. |
| **Background Schedulers & Tooling** | Implemented | Cron jobs (`bufferReleaseJob.js`, `overdueFeeJob.js`, `returnReminderJob.js`), `backend/scripts/minify-assets.js` (`frontend/dist/`), `backend/python/sync_terms.py`, and `backend/python/repo_audit.py`. |

### 2. Partially Connected / Local Fallback Features

| Area | Status | Gap / Current Behavior |
| :--- | :--- | :--- |
| **Balance & Late-Fee Settlement** | Partial | Backend `POST /api/customer/rentals/:id/pay-balance` and `/pay-late-fee` require an unconsumed, owner-matching `OBSERVED_SUCCESS` YouPI `sessionId`. `frontend/js/booking/my-rentals.js` currently calls those endpoints without creating/passing a `sessionId`, so clicking the buttons returns `PAYMENT_VERIFICATION_REQUIRED` until wired to a YouPI payment modal. |
| **Demand Radar Analytics** | Partial | `demand-radar.js` fetches live telemetry from `GET /api/analytics/demand-radar` (backed by `backend/python/demand_radar_engine.py` with JS fallback), but regional breakdown rows and offline display still use `SAMPLE_DATASETS` in `radar-telemetry.js`. |
| **Customer Rentals & Document Viewer** | Partial | `my-rentals.js` fetches `GET /api/customer/rentals` and saves lead time via `POST /api/customer/settings/reminder-lead-time`, but returns sample demo orders when a user has no orders and renders contract/invoice/handover pass previews as client-side text rather than downloading backend PDFs. |
| **YouPI-PG External Gateway** | Partial | Supports external server mode (`YOUPI_API_URL`, `YOUPI_MERCHANT_ID`, `YOUPI_MERCHANT_API_KEY`) and HMAC-signed webhooks (`POST /api/payments/youpi/webhook`), but defaults to local `DIRECT_UPI` URI/SVG QR generation when external gateway credentials are not set. |
| **Persistence Layer** | Partial | MongoDB Atlas is used when connected; catalog overlays, `PENDING_PAYMENT` holds, and fallback orders persist locally in `backend/data/runtime_state.json` (gitignored). Payment sessions (`youpiSessions`) and OTP caches (`otpCache`) remain in memory. |

### 3. Planned Features & Incomplete Frontend ↔ Backend Connections

| Feature / Connection | Current State | Planned Work |
| :--- | :--- | :--- |
| **AI Basket Builder (`basket-builder.html`)** | Client-side only (`basket-engine.js`) | Connect `basket-builder.js` to `POST /api/ai/basket-builder` (backend Gemini grounding already exists). |
| **Unmet Demand Capture** | Backend exists (`POST /api/demand-radar/unmet`, `GET /api/demand-radar/unmet`) | Add frontend submission form / search turnaway hook and Owner Radar panel. |
| **Rental Extension & PDF Documents** | Backend exists (`POST /api/orders/:id/extend`, `GET /api/orders/:id/contract-pdf`, `GET /api/orders/:id/handover-slip`) | Wire extension controls and PDF download links in `my-rentals.js`. |
| **PDF & Excel Report Exports** | Backend exists (`GET /api/admin/reports/export-pdf`, `GET /api/admin/reports/export-xlsx`) | Add authenticated download triggers in `reports-tables-export.js` (currently only CSV, client-side JSON, and print are wired). |
| **Planning Workspace Pages** | `localStorage`-only (`checklist.js`, `group-planner.js`, `notifications.js`, `reminders.js`, `wishlist.js`) | Add backend schemas/endpoints and sync per authenticated user. |
| **Category / Occasion / Pricing Pages** | Static `catalog-data.js` (`categories.js`, `occasions.js`, `pricing.js`) | Wire to `GET /api/categories` and `POST /api/pricing/calculate`. |
| **My Rentals Payment Flow** | Buttons hit `/pay-balance` and `/pay-late-fee` without `sessionId` | Launch YouPI-PG session & verification modal before calling settlement routes. |
| **Additional Auth & Optional ML Service** | Unused backend endpoints (`GET /api/auth/me`, `GET /api/auth/verification-status`, `/api/auth/appwrite/*`); optional `frontend/rentique_ai/` Flask server | Wire frontend session checks/Appwrite option if needed; deploy `rentique_ai/` behind `RENTIQUE_AI_URL` + `RENTIQUE_AI_API_KEY` for PyTorch/image inference. |
| **Production Multi-Instance State** | File/in-memory stores (`runtime_state.json`, `youpiSessions`, `otpCache`) | Move ephemeral sessions/OTPs and holds to durable MongoDB/Redis collections. |

> **Authentication Note:** SMS / Phone OTP has been intentionally removed from the project. Supported authentication methods are **Email OTP (Gmail SMTP)**, **Email + Password**, and **Google Sign-In**.

---

## Quick Start (Local Setup)

### 1. Prerequisites
- **Node.js** `>= 18`
- **npm** `>= 9`
- **Python 3** (for `backend/python/*.py` helpers and audit checks)
- **MongoDB Atlas** account (optional for local fallback, recommended for full persistence)

### 2. Configure Environment Variables
Place environment variables in `API_KEYS_VAULT/.env` (outside the Git repo), `rentflow-secrets/.env`, or `backend/.env`:
- `MONGODB_URI`
- `JWT_SECRET`
- `GEMINI_API_KEY` (and optional `GEMINI_MODEL`)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME`
- Optional: `GOOGLE_CLIENT_ID`, `YOUPI_UPI_ID`, `YOUPI_MERCHANT_NAME`, `YOUPI_WEBHOOK_SECRET`, `RENTIQUE_AI_URL`, `RENTIQUE_AI_API_KEY`

### 3. Build & Start the Unified Server
```bash
cd backend
npm install
npm start
```
`prestart` runs `node scripts/minify-assets.js` to populate `frontend/dist/`, and `server.js` serves both the REST API and all HTML pages on `http://localhost:5000`.

### 4. Useful Scripts & Verification
```bash
# Rebuild minified CSS/JS assets
node backend/scripts/minify-assets.js

# Run repository audit (secrets, terms parity, sitemap/defer, Python compile, catalog coverage)
python backend/python/repo_audit.py

# Sync Terms & Conditions HTML from .docx
python backend/python/sync_terms.py

# Auth, RBAC, YouPI, replay, balance-waiver & Owner Portal API checks
node backend/scripts/test-youpi-demo.js

# Live server route & API smoke suite (requires server running on :5000)
node frontend/test-rentique-suite.js
node backend/scripts/test-live-endpoints.js
```

> **Note:** Separate static hosting (`npx serve frontend`) does not proxy `/api/*` or replicate Express clean-route mappings in `backend/routes/pageRoutes.js`. Use `node backend/server.js` for full functionality.
