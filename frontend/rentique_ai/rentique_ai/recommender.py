"""Explainable content-based rental recommender.

Catalogue columns: product_id, title, description, category, rental_price_per_day (OWNER-PROVIDED, required to budget-filter),
  location, delivery_options (e.g. "pickup|delivery"), tags/occasions (optional "wedding|party"), approved (bool), booked_ranges ("2026-11-01..2026-11-03;...")
Retail prices/ratings are never used. Unavailable items are excluded from 'bookable'.
"""
from __future__ import annotations
import pandas as pd, numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

def _naive_ts(v):
    ts = pd.Timestamp(v)
    if pd.isna(ts):
        return ts
    return ts.tz_localize(None) if ts.tzinfo is not None else ts

def _ranges(s):
    out = []
    for part in str(s or "").split(";"):
        if ".." in part:
            a, b = part.split("..", 1)
            try:
                ta, tb = _naive_ts(a.strip()), _naive_ts(b.strip())
                if pd.notna(ta) and pd.notna(tb):
                    out.append((ta, tb))
            except Exception: pass
    return out

def is_available(booked_ranges, start, end) -> bool:
    try:
        s, e = _naive_ts(start), _naive_ts(end)
    except Exception:
        return False
    if pd.isna(s) or pd.isna(e) or s > e:
        return False
    return not any(s <= b and a <= e for a, b in _ranges(booked_ranges))

class Recommender:
    def __init__(self, catalogue: pd.DataFrame):
        c = catalogue.copy()
        for col in ("product_id", "title", "description", "category", "location", "delivery_options", "tags", "booked_ranges"):
            if col not in c: c[col] = ""
            c[col] = c[col].fillna("").astype(str)
        if "approved" not in c: c["approved"] = True
        if "rental_price_per_day" not in c: c["rental_price_per_day"] = np.nan
        c["rental_price_per_day"] = pd.to_numeric(c["rental_price_per_day"], errors="coerce")
        self.c = c[c.approved.astype(str).str.lower().isin(["true", "1", "yes"])].reset_index(drop=True)
        self.docs = (self.c.title + " " + self.c.title + " " + self.c.category + " " + self.c.tags.str.replace("|", " ") + " " + self.c.description).str.lower()
        self.v = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, stop_words="english")
        self.X = self.v.fit_transform(self.docs) if len(self.c) else None

    def recommend(self, query="", category=None, occasion=None, location=None, budget_per_day=None,
                  start=None, end=None, delivery=None, top_k=10) -> dict:
        if self.X is None: return {"results": [], "note": "empty catalogue"}
        q = " ".join(x for x in (query, occasion, category) if x).lower()
        sim = cosine_similarity(self.v.transform([q]), self.X)[0] if q.strip() else np.zeros(len(self.c))
        res, excluded = [], {"unavailable": 0, "over_budget": 0, "wrong_category": 0}
        for i, r in self.c.iterrows():
            why = []
            if category and r.category.lower() != category.lower():
                excluded["wrong_category"] += 1; continue
            bookable, avail_note = None, "No rental dates given; availability not checked."
            if start and end:
                bookable = is_available(r.booked_ranges, start, end)
                if not bookable: excluded["unavailable"] += 1; continue
                avail_note = "No booking conflicts recorded for those dates."
            if budget_per_day is not None:
                if np.isnan(r.rental_price_per_day): why.append("owner has not set a rental price (budget not checked)")
                elif r.rental_price_per_day > budget_per_day: excluded["over_budget"] += 1; continue
                else: why.append(f"within budget ({r.rental_price_per_day:g}/day)")
            score = float(sim[i])
            if sim[i] > 0: why.insert(0, f"text match with your search ({sim[i]:.2f})")
            if category: score += 0.2; why.append(f"category = {r.category}")
            if occasion and occasion.lower() in r.tags.lower(): score += 0.2; why.append(f"tagged for {occasion}")
            if location:
                if location.lower() in r.location.lower(): score += 0.15; why.append(f"located in {r.location}")
            if delivery and delivery.lower() in r.delivery_options.lower(): score += 0.05; why.append(f"offers {delivery}")
            if score <= 0 and (q.strip() or location): continue
            res.append({"product_id": r.product_id, "title": r.title, "category": r.category, "score": round(score, 4),
                        "rental_price_per_day": None if np.isnan(r.rental_price_per_day) else float(r.rental_price_per_day),
                        "bookable_for_requested_dates": bookable, "availability_note": avail_note, "reasons": why})
        res.sort(key=lambda x: -x["score"])
        k = max(1, int(top_k or 1))
        return {"results": res[:k], "excluded_counts": excluded, "method": "tfidf_content_based_with_rule_filters"}
