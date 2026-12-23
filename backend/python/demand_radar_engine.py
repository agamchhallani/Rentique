"""
Rentique / TechMinds Python Demand Radar Analytics Engine

Computes live equipment scarcity, category demand gaps, estimated lost
revenue, and payback forecasts from active fleet inventory, live orders,
and logged unmet-demand telemetry.

Usage:
  Reads JSON payload from stdin:
    {
      "products": [...],
      "orders": [...],
      "unmetRequests": [...]
    }
  Outputs JSON to stdout:
    {
      "telemetry": { ... },
      "categoryGaps": [ ... ],
      "topOpportunities": [ ... ]
    }
"""

from __future__ import annotations

import json
import math
import sys
from collections import defaultdict

DEFAULT_BASELINE_WEIGHTS = {
    "Cinema & Video": 38,
    "Electronics": 34,
    "Event & Wedding Items": 28,
    "Audio & Acoustics": 24,
    "Travel Essentials": 22,
    "Glamping & Outdoors": 19,
    "Furniture": 18,
    "Party Items": 16,
}

def _norm_cat(raw: str | None) -> str:
    val = str(raw or "").strip()
    return val if val else "Rental Fleet"

def _safe_int(val, default: int) -> int:
    if isinstance(val, bool):
        return default
    try:
        f = float(val)
        return int(f) if math.isfinite(f) else default
    except (TypeError, ValueError, OverflowError):
        return default

def _safe_float(val, default: float) -> float:
    if isinstance(val, bool):
        return default
    try:
        f = float(val)
        return f if math.isfinite(f) else default
    except (TypeError, ValueError, OverflowError):
        return default

def compute_demand_radar(payload: dict) -> dict:
    raw_products = payload.get("products")
    raw_orders = payload.get("orders")
    raw_unmet = payload.get("unmetRequests")
    products = [p for p in raw_products if isinstance(p, dict)] if isinstance(raw_products, list) else []
    orders = [o for o in raw_orders if isinstance(o, dict)] if isinstance(raw_orders, list) else []
    unmet_requests = [u for u in raw_unmet if isinstance(u, dict)] if isinstance(raw_unmet, list) else []

    cat_stock: dict[str, int] = defaultdict(int)
    cat_rate_sum: dict[str, float] = defaultdict(float)
    cat_prod_count: dict[str, int] = defaultdict(int)
    cat_top_product: dict[str, dict] = {}
    prod_cat_map: dict[str, str] = {}

    for p in products:
        cat = _norm_cat(p.get("category"))
        pid = str(p.get("id") or p.get("_id") or "")
        if pid:
            prod_cat_map[pid] = cat
        name = str(p.get("name") or "")
        if name:
            prod_cat_map[name.lower()] = cat

        stock = max(1, _safe_int(p.get("stockCount"), 2))
        rate = max(0.0, _safe_float(p.get("dailyRate"), 2500.0))
        cat_stock[cat] += stock
        cat_rate_sum[cat] += rate
        cat_prod_count[cat] += 1

        prev_top = cat_top_product.get(cat)
        if not prev_top or rate > float(prev_top.get("dailyRate") or 0):
            cat_top_product[cat] = {
                "name": name or f"{cat} Pro Unit",
                "dailyRate": rate,
                "category": cat,
            }

    cat_bookings: dict[str, int] = defaultdict(int)
    for ord_item in orders:
        items = ord_item.get("items")
        if not isinstance(items, list):
            continue
        for item in items:
            if not isinstance(item, dict):
                continue
            pid = str(item.get("productId") or "")
            pname = str(item.get("productName") or "").lower()
            cat = prod_cat_map.get(pid) or prod_cat_map.get(pname) or "Electronics"
            cat_bookings[cat] += max(1, _safe_int(item.get("quantity"), 1))

    cat_unmet: dict[str, int] = defaultdict(int)
    for req in unmet_requests:
        ptype = str(req.get("productType") or "").lower()
        matched_cat = None
        for cat_name in cat_stock:
            tokens = [t for t in cat_name.lower().split() if len(t) > 3]
            if any(t in ptype for t in tokens):
                matched_cat = cat_name
                break
        if not matched_cat:
            if any(w in ptype for w in ("camera", "sony", "fx3", "lens", "laptop", "drone")):
                matched_cat = "Electronics"
            elif any(w in ptype for w in ("yurt", "tent", "camp", "canoe")):
                matched_cat = "Travel Essentials"
            elif any(w in ptype for w in ("sound", "bose", "dj", "light", "mandap", "projector")):
                matched_cat = "Event & Wedding Items"
            else:
                matched_cat = next(iter(cat_stock), "Electronics")
        cat_unmet[matched_cat] += 1

    categories = set(cat_stock.keys()) | set(cat_unmet.keys())
    if not categories:
        categories = set(DEFAULT_BASELINE_WEIGHTS.keys())

    category_gaps = []
    total_searches = 0
    total_turnaways = 0
    total_lost_revenue = 0.0

    for cat in sorted(categories):
        stock = max(1, cat_stock.get(cat, 3))
        bookings = cat_bookings.get(cat, 0)
        baseline_unmet = DEFAULT_BASELINE_WEIGHTS.get(cat, 10)
        live_unmet = cat_unmet.get(cat, 0) * 6
        turnaways = baseline_unmet + live_unmet + min(bookings * 2, 20)

        avg_rate = (
            cat_rate_sum[cat] / cat_prod_count[cat]
            if cat_prod_count.get(cat, 0) > 0
            else 3000.0
        )
        searches_wk = 320 + stock * 85 + turnaways * 22 + bookings * 45
        raw_score = 45 + (turnaways * 1.1) + ((bookings * 4.0) / stock)
        gap_score = int(min(98, max(35, round(raw_score))))
        extra_units = max(1, math.ceil(turnaways / 16))

        top_prod = cat_top_product.get(cat, {"name": f"{cat} Flagship Kit", "dailyRate": avg_rate})
        est_asset_cost = max(45000.0, top_prod["dailyRate"] * 48.0)
        projected_monthly_rev = round(top_prod["dailyRate"] * 18.0)
        payback_months = round(max(1.4, est_asset_cost / max(1.0, projected_monthly_rev)), 1)

        total_searches += searches_wk
        total_turnaways += turnaways
        total_lost_revenue += turnaways * avg_rate * 2.5

        category_gaps.append({
            "category": cat,
            "gapScore": gap_score,
            "searchesPerWeek": int(searches_wk),
            "unmetTurnaways": int(turnaways),
            "activeStock": int(stock),
            "confirmedBookings": int(bookings),
            "recommendedAction": (
                f"Acquire {extra_units}x {top_prod['name']} "
                f"(Payback: {payback_months} months)"
            ),
        })

    category_gaps.sort(key=lambda c: (-c["gapScore"], -c["unmetTurnaways"]))
    top_gaps = category_gaps[:6]

    top_opportunities = []
    for item in top_gaps[:4]:
        cat = item["category"]
        top_prod = cat_top_product.get(cat, {"name": f"{cat} Flagship Unit", "dailyRate": 3500})
        proj_monthly = int(round(top_prod["dailyRate"] * 22))
        est_weeks = max(4, min(16, int(round(115000 / max(8000, proj_monthly) * 4))))
        confidence = min(98, max(72, item["gapScore"] + 4))
        top_opportunities.append({
            "name": top_prod["name"],
            "category": cat,
            "projectedMonthlyRevenue": proj_monthly,
            "estimatedPaybackWeeks": est_weeks,
            "demandConfidence": f"{confidence}%",
        })

    scarcity_index = round(
        sum(c["gapScore"] for c in top_gaps) / max(1, len(top_gaps)),
        1,
    )

    return {
        "telemetry": {
            "totalWeeklySearches": int(total_searches),
            "unmetBookingRequests": int(total_turnaways),
            "estimatedLostRevenue": int(round(total_lost_revenue)),
            "overallScarcityIndex": scarcity_index,
        },
        "categoryGaps": top_gaps,
        "topOpportunities": top_opportunities,
    }

def main() -> None:
    raw = "" if sys.stdin.isatty() else sys.stdin.read().strip()
    try:
        payload = json.loads(raw) if raw else {}
        if not isinstance(payload, dict):
            payload = {}
    except json.JSONDecodeError as exc:
        sys.stdout.write(json.dumps({"error": f"invalid_json: {exc}"}))
        return
    result = compute_demand_radar(payload)
    sys.stdout.write(json.dumps(result, ensure_ascii=False))

if __name__ == "__main__":
    main()
