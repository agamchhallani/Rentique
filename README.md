# 🌟 RentFlow Luxe — Curated Luxury Peer-to-Peer Rental Network

[![Node.js](https://img.shields.io/badge/Node.js-v18+-green.svg)](https://nodejs.org/)
[![Express.js](https://img.shields.io/badge/Express-4.x-lightgrey.svg)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas%20M0-brightgreen.svg)](https://cloud.mongodb.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**RentFlow** (Rentique Luxe) is a full-stack, enterprise-grade peer-to-peer luxury rental platform designed for high-value assets across high-fashion apparel, pro cinema rigs, audio arrays, glamping equipment, and watercraft.

---

## 📁 Repository Structure

```
RENTFLOW_FOR_GITPUSH/
├── frontend/             # High-performance Vanilla HTML5/CSS3/JS UI
│   ├── index.html        # Curated Hero Search & Dynamic Categories
│   ├── products.html     # Live Catalog, Multi-Token Filter & Instant Search
│   ├── product.html      # Dynamic Product Detail, Booking & Calendar
│   ├── login.html        # Google One-Tap, Phone OTP & Passwordless Auth
│   ├── signup.html       # Verified KYC Registration with Instant OTP
│   ├── checkout.html     # Multi-step Checkout with YouPI-PG UPI & Security Deposit
│   ├── dashboard.html    # User Dashboard, Booking History & Activity
│   ├── my-rentals.html   # Customer Handover Passes, Extensions & Return Actions
│   ├── admin.html        # Operations, Pricing, Fleet & Inspection Manager
│   ├── basket-builder.html & demand-radar.html # AI Rental Bundle Builder & Unmet Demand Analytics
│   ├── css/              # Luxury Glassmorphism & Gold/Dark Theme Stylesheets
│   ├── js/               # Catalog, State Management, API & Auth Handlers
│   └── rentique_ai/      # Standalone Python ML & Image Pipeline Service
│
├── backend/              # Node.js + Express REST API Server
│   ├── config/           # MongoDB Atlas, Nodemailer, YouPI-PG UPI, Cloudinary, Gemini
│   ├── controllers/      # Auth, Products, Orders, KYC, Analytics, Webhooks
│   ├── middleware/       # JWT Auth, Role Verification, Rate Limiting, Error Handler
│   ├── models/           # Mongoose Schemas (User, Product, Order, Rental, Review)
│   ├── python/           # Category/Rate Predictor, Demand Engine, Terms Sync & QA Audit
│   ├── services/         # Email (Nodemailer), PDF, Export, AI (Gemini)
│   └── server.js         # Central Express application entry point
│
├── .gitignore            # Unified rules preventing secret, cache, and model leaks
└── .env.example          # Single unified configuration template with placeholder keys
```

---

## ⚡ Key Platform Features

1. **Intelligent Live Search & Catalog**:
   - Multi-token relevance algorithm matching titles, categories, tags, specifications, and SKU codes in real time.
   - City alias mapping (e.g. Bangalore ↔ Bengaluru, Delhi NCR ↔ Delhi).
   - Dynamic price-range slider, instant availability dates, and luxury tier filters.

2. **Dual-Factor Authentication & Verification**:
   - Google Sign-In & Google One-Tap powered by Google Identity Services (GIS).
   - Mandatory 6-digit OTP delivery to user's registered Gmail with branded luxury HTML templates.

3. **Dynamic Pricing & Flexible Durations**:
   - Tiered daily, weekend, weekly, and monthly rates with auto-calculated duration discounts.
   - Automated refundable security deposit calculation and transparent invoice breakdowns.

4. **YouPI-PG Direct UPI Checkout Integration**:
   - Dynamic `upi://pay` URI & SVG QR code generation (0% platform fee) supporting GPay, PhonePe, Paytm, and BHIM.
   - Supports ₹0 instant checkout waiver, one-click `"I Have Paid"` confirmation, optional UTR entry, and HMAC-SHA256 webhook verification.

5. **AI Assistant & Basket Builder**:
   - Google Gemini AI integration providing custom rental recommendations tailored to budget, occasion, and guest count.

---

## 🚀 Quick Start Guide (Local Setup)

### 1. Prerequisites
- **Node.js** (v18.0.0 or higher)
- **npm** (v9.0.0 or higher)
- **MongoDB Atlas** account (or local MongoDB)

### 2. Configure Environment Variables
1. Copy `.env.example` to `backend/.env`:
   ```bash
   cp .env.example backend/.env
   ```
2. Open `backend/.env` and paste your credentials from the `API_KEYS_VAULT` folder.

### 3. Start Unified Server (Backend + Frontend)
```bash
cd backend
npm install
node server.js
```
The unified server serves both the REST API and `frontend/` on `http://localhost:5000` (Checkout: `http://localhost:5000/checkout.html`).

### 4. (Optional) Serve Frontend Separately
If you want to run static hosting independently:
```bash
cd frontend
npx serve -l 3000
```
