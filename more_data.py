"""
Rentique / TechMinds AI Copilot Data Generator (`more_data.py`)

Generates and syncs extended catalog items, categories, occasions,
TechMinds Terms & Escrow policies, and conversational FAQs into:
  1. frontend/js/ai-copilot.js  (between // <MORE_DATA_START> ... // <MORE_DATA_END>)
  2. backend/data/more_data.json (grounded by backend/services/geminiService.js)

Run:
  python more_data.py
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
CATALOG_DATA_JS = ROOT_DIR / "frontend" / "js" / "catalog" / "catalog-data.js"
COPILOT_JS = ROOT_DIR / "frontend" / "js" / "core" / "ai-copilot.js"
BACKEND_JSON = ROOT_DIR / "backend" / "data" / "more_data.json"

PLATFORM_POLICIES = {
    "platformName": "TechMinds Rental Management Platform (Rentique)",
    "effectiveDate": "22 October 2026",
    "currency": "INR",
    "durationDiscounts": {
        "1_to_2_days": "0% (Standard Daily Rate)",
        "3_to_6_days": "10% Multi-Day Discount",
        "7_to_13_days": "18% Weekly Saver Discount (Weekly option appears for >7 days)",
        "14_plus_days": "25% Extended Lease Discount",
    },
    "turnaroundBufferHours": 4,
    "lateReturnPenalty": "15% of applicable daily rental rate per overdue day",
    "cleaningFeeExample": "Up to ₹500 proposed example for excessive cleaning where justified & disclosed",
    "paymentGateway": "YouPI-PG Direct UPI (Full Rental + Deposit, Deposit Escrow Only, or ₹0 Confirm)",
    "loginRequirement": "Customer account login is required before booking or paying.",
    "ownerPortalSync": "Confirmed orders sync in real time to Owner Operations, Inventory, Stats, and Reports.",
    "legalAndGrievance": {
        "digitalContracts": "Section 10A of the Information Technology Act, 2000",
        "privacy": "Digital Personal Data Protection Act, 2023",
        "grievanceSla": "Acknowledgement within 48 hours; redressal within 1 month (Consumer Protection E-Commerce Rules, 2020)",
    },
}

EXTRA_CATALOG_ITEMS = [
    {
        "id": "3",
        "name": "Artisanal Campfire Feast Cooking Kit",
        "category": "Kitchen & Household Equipment",
        "dailyRate": 2200,
        "securityDeposit": 1500,
        "stockCount": 6,
        "availableUnits": 5,
        "imageUrl": "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80",
        "shortDesc": "Pre-seasoned cast iron dutch oven, tripod hanging grill & chef campfire knives.",
        "productUrl": "/product.html?id=3",
    },
    {
        "id": "4",
        "name": "Twin Cedar Lakeside Canoes Package",
        "category": "Travel Essentials",
        "dailyRate": 5600,
        "securityDeposit": 4000,
        "stockCount": 2,
        "availableUnits": 1,
        "imageUrl": "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=800&q=80",
        "shortDesc": "Pair of hand-crafted 16ft cedar strip canoes with ash paddles, vests & vehicle rack.",
        "productUrl": "/product.html?id=4",
    },
    {
        "id": "5",
        "name": "Alpine Mountain Sauna & Cedar Soak",
        "category": "Home & Garden Equipment",
        "dailyRate": 6400,
        "securityDeposit": 6000,
        "stockCount": 2,
        "availableUnits": 1,
        "imageUrl": "https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=800&q=80",
        "shortDesc": "Mobile wood-fired red cedar barrel sauna with Harvia stove, volcanic stones & plunge tub.",
        "productUrl": "/product.html?id=5",
    },
    {
        "id": "PRJ-01",
        "name": "Laser Cinema 4K Venue Projector (Optoma CinemaX)",
        "category": "Event & Wedding Items",
        "dailyRate": 4200,
        "securityDeposit": 6000,
        "stockCount": 3,
        "availableUnits": 2,
        "imageUrl": "https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?auto=format&fit=crop&w=800&q=80",
        "shortDesc": "Ultra Short Throw 4K UHD laser projector with 3,000 ANSI lumens & NuForce soundbar.",
        "productUrl": "/products.html?q=projector",
        "lumens": "3,000 ANSI Lumens",
        "resolution": "4K UHD (3840 x 2160)",
        "bestFor": "College Fests, Auditorium Screenings, Corporate Keynotes",
    },
    {
        "id": "PRJ-02",
        "name": "Pro Portable Cinema Beam Projector (Anker Nebula Cosmos)",
        "category": "Party Items",
        "dailyRate": 2400,
        "securityDeposit": 3000,
        "stockCount": 5,
        "availableUnits": 4,
        "imageUrl": "https://images.unsplash.com/photo-1478720568477-152d9b164e26?auto=format&fit=crop&w=800&q=80",
        "shortDesc": "Compact 1080p smart projector with 900 ANSI lumens, autofocus & built-in speakers.",
        "productUrl": "/products.html?q=projector",
        "lumens": "900 ANSI Lumens",
        "resolution": "Full HD 1080p",
        "bestFor": "Outdoor Glamping Nights, Student Hostels, Evening Screenings",
    },
    {
        "id": "COMP-01",
        "name": "ASUS ProArt StudioBook 16 i9-14900HX RTX 4090 Workstation",
        "category": "Electronics",
        "dailyRate": 3200,
        "securityDeposit": 5000,
        "stockCount": 4,
        "availableUnits": 3,
        "imageUrl": "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=800&q=80",
        "shortDesc": "24-Core i9, RTX 4090 16GB, 64GB DDR5 & Calman-verified 4K OLED for AI, 3D & video editing.",
        "productUrl": "/products.html?category=electronics",
    },
    {
        "id": "VEH-01",
        "name": "Chauffeured Executive Electric Luxury Wedding Sedan",
        "category": "Bikes, Scooters & Cycles",
        "dailyRate": 7500,
        "securityDeposit": 8000,
        "stockCount": 2,
        "availableUnits": 2,
        "imageUrl": "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=800&q=80",
        "shortDesc": "Executive VIP arrival sedan with floral ribbon trim options for weddings & red-carpet shoots.",
        "productUrl": "/products.html?category=bikes-scooters-cycles",
    },
]

KNOWLEDGE_FAQS = [
    {
        "id": "faq-youpi-payment",
        "keywords": ["upi", "youpi", "razorpay", "pay online", "qr code", "utr", "zero pay", "0 rupee"],
        "answer": (
            "**YouPI-PG Direct UPI Payments**:\n"
            "Rentique accepts direct UPI via **YouPI-PG** (GPay, PhonePe, Paytm, BHIM) with three flexible options:\n"
            "• **Full Rental + Security Deposit**: Settled upfront with zero pickup balance.\n"
            "• **Security Deposit Escrow Only**: Pay the refundable deposit online and rental charges at pickup.\n"
            "• **₹0 Direct UPI Confirm**: Waive payable during testing/zero-pay mode and confirm immediately.\n"
            "• **Login Required**: You must be signed in before creating a UPI session or confirming payment."
        ),
    },
    {
        "id": "faq-direct-booking",
        "keywords": ["direct book", "book directly", "book inside", "how to book", "instant book"],
        "productIds": ["1", "FURN-01"],
        "expandBooking": True,
        "answer": (
            "**Direct Booking Inside AI Copilot**:\n"
            "You can reserve equipment right here without leaving the page:\n"
            "1. Click **Book Directly** on any card below.\n"
            "2. Choose your **Start & End dates** (live availability checks automatically).\n"
            "3. Select your payment mode, accept the **TechMinds Terms**, and confirm via **YouPI UPI**."
        ),
    },
    {
        "id": "faq-discounts-billing",
        "keywords": ["discount", "weekly", "monthly", "10%", "18%", "25%", "price breakdown", "tier"],
        "answer": (
            "**Transparent Duration Discounts & Billing Rules**:\n"
            "• **1–2 Days**: Standard Daily Rate (`Daily` billing shown).\n"
            "• **3–6 Days**: **10% Multi-Day Discount** automatically applied.\n"
            "• **7+ Days**: **Weekly** option unlocks with **18% Weekly Saver Discount**.\n"
            "• **14+ Days**: **25% Extended Lease Discount** applied to eligible base rental charges.\n"
            "*Note: Switching Daily/Weekly billing keeps your chosen booking dates unchanged.*"
        ),
    },
    {
        "id": "faq-late-cleaning-buffer",
        "keywords": ["late fee", "overdue", "15%", "buffer", "turnaround", "cleaning", "damage", "500"],
        "answer": (
            "**Turnaround Buffer, Inspection & Late Policy (TechMinds Terms)**:\n"
            "• **4-Hour Buffer**: Every booking includes a mandatory 4-hour turnaround buffer between rentals for sanitization & diagnostics.\n"
            "• **Late Returns**: Overdue items accrue **15% of the daily rental rate per overdue day**.\n"
            "• **Return Grading**: Pristine (no charge), Minor Wear / Excess Cleaning (proposed ₹500 example where disclosed), or Evidenced Damage.\n"
            "• **Formula**: `Net Refund = Security Deposit − Valid Late Fees − Valid Cleaning Fees − Valid Damage`."
        ),
    },
    {
        "id": "faq-legal-terms",
        "keywords": ["terms", "conditions", "legal", "privacy", "dpdp", "grievance", "complaint", "section 10a", "signature"],
        "answer": (
            "**TechMinds Legal, Privacy & Consumer Protections**:\n"
            "• **Digital Contracts**: Electronic acceptance is recognised under Section 10A of the IT Act, 2000.\n"
            "• **Privacy**: Personal data is handled under the Digital Personal Data Protection Act, 2023.\n"
            "• **Grievance SLA**: Consumer complaints are acknowledged within **48 hours** and addressed within **1 month** under the Consumer Protection (E-Commerce) Rules, 2020.\n"
            "Full 21-clause terms are displayed at `/terms.html` and inside Checkout's Digital Rental Agreement."
        ),
    },
    {
        "id": "faq-bikes-ev",
        "keywords": ["bike", "scooter", "ather", "royal enfield", "hunter", "two wheeler", "ev scooter", "ride"],
        "productIds": ["BIKE-01", "BIKE-02"],
        "answer": (
            "**Two-Wheelers, Scooters & EV Rentals**:\n"
            "We offer both petrol cruisers and smart electric scooters with helmets and GPS tracking:\n"
            "• **Royal Enfield Hunter 350** (`BIKE-01`): ₹1,200/day • 349cc city cruiser.\n"
            "• **Ather 450X Gen 3 EV Scooter** (`BIKE-02`): ₹750/day • Smart touchscreen dashboard & fast charging."
        ),
    },
    {
        "id": "faq-bridal-jewellery",
        "keywords": ["lehenga", "sherwani", "bridal", "groom", "jewellery", "jewelry", "kundan", "polki", "choker", "outfit", "clothing"],
        "productIds": ["CLTH-01", "CLTH-02", "JWL-01"],
        "answer": (
            "**Bridal Couture, Groom Sherwanis & Heritage Jewellery**:\n"
            "• **Crimson Zardozi Bridal Lehenga** (`CLTH-01`): ₹5,500/day • Custom fitting & dry-clean included.\n"
            "• **Ivory Raw Silk Groom Sherwani** (`CLTH-02`): ₹3,800/day • Includes silk safa & stole.\n"
            "• **Kundan Polki Choker & Matha Patti** (`JWL-01`): ₹3,200/day • Handcrafted heritage bridal set."
        ),
    },
    {
        "id": "faq-music-instruments",
        "keywords": ["piano", "yamaha", "guitar", "fender", "musical", "instrument", "band"],
        "productIds": ["MUS-01", "MUS-02"],
        "answer": (
            "**Musical Instruments & Studio Gear**:\n"
            "• **Yamaha Clavinova CLP-745 Digital Grand Piano** (`MUS-01`): ₹2,500/day • 88-key GrandTouch weighted keys.\n"
            "• **Fender American Ultra Stratocaster + GTX Amp** (`MUS-02`): ₹1,800/day • Ready for live stage or studio."
        ),
    },
    {
        "id": "faq-books-study",
        "keywords": ["book", "upsc", "study", "exam", "textbook", "library", "notes"],
        "productIds": ["BOOK-01", "ELEC-02"],
        "answer": (
            "**Books & Study Material**:\n"
            "• **UPSC Civil Services Complete Master Reference Library** (`BOOK-01`): Only **₹250/day** (25% off on 14+ day study leases!).\n"
            "Pair it with an ergonomic chair or MacBook Pro workstation (`ELEC-02`) for exam prep."
        ),
    },
    {
        "id": "faq-beauty-decor",
        "keywords": ["beauty", "dyson", "airwrap", "hair", "styling", "decor", "urli", "brass", "fountain"],
        "productIds": ["BTY-01", "DEC-01"],
        "answer": (
            "**Beauty Styling & Event Aesthetics**:\n"
            "• **Dyson Airwrap Multi-Styler Complete Long** (`BTY-01`): ₹850/day • Ideal for weddings & shoots.\n"
            "• **Antique Brass Urli & Floral Backdrop Kit** (`DEC-01`): ₹1,800/day • Instant festive entrance focal piece."
        ),
    },
    {
        "id": "faq-garden-kitchen-care",
        "keywords": ["garden", "lawn", "mower", "wheelchair", "medical", "chafing", "buffet", "catering", "fridge", "refrigerator"],
        "productIds": ["GRDN-01", "OTHR-01", "KTCH-01", "APP-02"],
        "answer": (
            "**Home, Garden, Catering & Assistive Rentals**:\n"
            "• **Husqvarna Automower 415X Lawn Mower** (`GRDN-01`): ₹950/day\n"
            "• **Buffet Roll-Top Chafing Dish Set (6 Units)** (`KTCH-01`): ₹1,800/day\n"
            "• **Lightweight Aluminum Transport Wheelchair** (`OTHR-01`): ₹350/day\n"
            "• **Samsung 324L Smart Inverter Refrigerator** (`APP-02`): ₹650/day"
        ),
    },
    {
        "id": "faq-owner-portal",
        "keywords": ["owner", "admin", "portal", "gantt", "dispatch", "inventory sync"],
        "answer": (
            "**Owner Portal & Live Inventory Synchronization**:\n"
            "Whenever a logged-in customer completes a booking via Checkout or AI Copilot **Direct Booking**, "
            "unit custody, revenue KPIs, Operations Dispatch queues, and Inventory Gantt slots update immediately across `/dashboard.html`, `/admin-operations.html`, `/admin-inventory.html`, and `/admin-reports.html`."
        ),
    },
]

def load_catalog_data_from_js() -> dict:
    """Safely inspect frontend/js/catalog-data.js using Node so Python stays synced."""
    js_loader = (
        "const d = require(process.argv[1]);"
        "process.stdout.write(JSON.stringify({"
        "categories: d.CATEGORIES || [],"
        "occasions: d.OCCASIONS || [],"
        "products: d.PRODUCTS || []"
        "}));"
    )
    try:
        res = subprocess.run(
            ["node", "-e", js_loader, str(CATALOG_DATA_JS)],
            capture_output=True,
            text=True,
            encoding="utf-8",
            check=True,
        )
        return json.loads(res.stdout)
    except (FileNotFoundError, subprocess.CalledProcessError, json.JSONDecodeError) as exc:
        raise RuntimeError(f"Failed loading {CATALOG_DATA_JS.name} via Node: {exc}") from exc

def merge_catalog(base_products: list[dict], extras: list[dict]) -> list[dict]:
    """Deduplicate catalog by string product ID, enriching each record for AI Copilot."""
    by_id: dict[str, dict] = {}
    for p in base_products:
        pid = str(p.get("id", "")).strip()
        if not pid:
            continue
        stock = p.get("stockCount") if p.get("stockCount") is not None else 1
        avail = p.get("availableUnits") if p.get("availableUnits") is not None else stock
        by_id[pid] = {
            "id": pid,
            "name": p.get("name", ""),
            "category": p.get("category", "Rental Fleet"),
            "categoryId": p.get("categoryId", ""),
            "dailyRate": p.get("dailyRate") if p.get("dailyRate") is not None else 0,
            "securityDeposit": p.get("securityDeposit") if p.get("securityDeposit") is not None else 0,
            "stockCount": stock,
            "availableUnits": avail,
            "maintenanceBufferHours": p.get("maintenanceBufferHours") if p.get("maintenanceBufferHours") is not None else 4,
            "imageUrl": p.get("imageUrl", ""),
            "shortDesc": p.get("shortDesc") or p.get("description", ""),
            "productUrl": f"/product.html?id={pid}",
        }

    for extra in extras:
        pid = str(extra["id"]).strip()
        if pid not in by_id:
            by_id[pid] = dict(extra)
        else:
            merged = dict(by_id[pid])
            for k, v in extra.items():
                if v not in (None, ""):
                    merged.setdefault(k, v)
            by_id[pid] = merged

    return list(by_id.values())

def write_backend_more_data(payload: dict) -> None:
    BACKEND_JSON.parent.mkdir(parents=True, exist_ok=True)
    BACKEND_JSON.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )

def inject_into_copilot_js(payload: dict) -> None:
    content = COPILOT_JS.read_text(encoding="utf-8")
    start_marker = "    // <MORE_DATA_START>"
    end_marker = "    // <MORE_DATA_END>"

    if start_marker not in content or end_marker not in content:
        raise RuntimeError("Missing <MORE_DATA_START>/<MORE_DATA_END> markers in frontend/js/ai-copilot.js")

    start_idx = content.index(start_marker)
    end_idx = content.index(end_marker, start_idx) + len(end_marker)

    cats_compact = [
        {"id": c.get("id"), "name": c.get("name"), "icon": c.get("icon"), "description": c.get("description")}
        for c in payload["categories"]
    ]
    occs_compact = [
        {"id": o.get("id"), "name": o.get("name"), "icon": o.get("icon")}
        for o in payload["occasions"]
    ]

    block_lines = [
        start_marker,
        f"    const MOCK_CATALOG = {json.dumps(payload['catalog'], indent=8, ensure_ascii=False)};",
        f"    const COPILOT_CATEGORIES = {json.dumps(cats_compact, indent=8, ensure_ascii=False)};",
        f"    const COPILOT_OCCASIONS = {json.dumps(occs_compact, indent=8, ensure_ascii=False)};",
        f"    const COPILOT_POLICIES = {json.dumps(payload['policies'], indent=8, ensure_ascii=False)};",
        f"    const COPILOT_KNOWLEDGE_FAQS = {json.dumps(payload['faqs'], indent=8, ensure_ascii=False)};",
        end_marker,
    ]
    new_block = "\n".join(block_lines)
    updated = content[:start_idx] + new_block + content[end_idx:]
    COPILOT_JS.write_text(updated, encoding="utf-8")

def main() -> None:
    cat_bundle = load_catalog_data_from_js()
    merged_catalog = merge_catalog(cat_bundle["products"], EXTRA_CATALOG_ITEMS)

    payload = {
        "generatedBy": "more_data.py",
        "policies": PLATFORM_POLICIES,
        "categories": cat_bundle["categories"],
        "occasions": cat_bundle["occasions"],
        "catalog": merged_catalog,
        "faqs": KNOWLEDGE_FAQS,
    }

    write_backend_more_data(payload)
    inject_into_copilot_js(payload)

    print(
        f"MORE_DATA_SYNCED_OK | catalog={len(merged_catalog)} | "
        f"categories={len(cat_bundle['categories'])} | occasions={len(cat_bundle['occasions'])} | "
        f"faqs={len(KNOWLEDGE_FAQS)}"
    )

if __name__ == "__main__":
    main()
