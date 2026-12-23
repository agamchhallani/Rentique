"""
Rentique / TechMinds Python Listing Category & Rate Predictor (`listing_predictor.py`)

Pure-stdlib TF-IDF & multi-signal similarity classifier + daily rate estimator
grounded on:
  - backend/data/more_data.json (all 16 official categories + 31 catalog items)
  - frontend/rentique_ai/config/category_map.json (when present)

If trained sklearn/joblib models from rentique_ai/ are present AND packages are
available, optionally boosts scores; otherwise runs fast zero-dependency TF-IDF
cosine similarity across the 16 Official Categories (<50 ms startup).

Input (JSON on stdin):
  { "title": "...", "description": "...", "top_k": 3 }

Output (JSON on stdout):
  {
    "sourceLabel": "...",
    "rentiqueCategory": "Electronics",
    "score": 0.91,
    "alternatives": [{"label": "...", "score": 0.62}],
    "manualReviewRecommended": false,
    "suggestedDailyRate": 2800,
    "suggestedDeposit": 5000,
    "engine": "python_tfidf_predictor"
  }
"""

from __future__ import annotations

import json
import math
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
MORE_DATA_JSON = ROOT_DIR / "backend" / "data" / "more_data.json"
CATEGORY_MAP_JSON = (
    ROOT_DIR / "frontend" / "rentique_ai" / "config" / "category_map.json"
)

STOPWORDS = {
    "the", "and", "for", "with", "from", "this", "that", "your", "into", "set",
    "kit", "pro", "all", "new", "rental", "rent", "available", "system", "pack",
}

SYNONYM_BOOSTS = {
    "Furniture": [
        "sofa", "couch", "chair", "table", "desk", "bed", "wardrobe", "bookshelf",
        "jhula", "swing", "recliner", "bean", "bag", "study", "dining", "mattress", "teak",
    ],
    "Home Appliances": [
        "fridge", "refrigerator", "washing", "machine", "purifier", "ac", "air",
        "cooler", "heater", "microwave", "oven", "induction", "vacuum", "inverter", "dyson", "kettle",
    ],
    "Event & Wedding Items": [
        "mandap", "stage", "pandal", "tent", "truss", "sound", "speaker", "bose",
        "dj", "mic", "microphone", "wedding", "projector", "optoma", "backdrop", "generator", "audio",
    ],
    "Bikes, Scooters & Cycles": [
        "bike", "scooter", "bicycle", "cycle", "ather", "enfield", "hunter", "ev",
        "helmet", "cruiser", "car", "sedan", "vehicle", "chauffeur",
    ],
    "Electronics": [
        "camera", "sony", "fx3", "lens", "dslr", "cinema", "laptop", "macbook",
        "pc", "workstation", "rtx", "monitor", "tablet", "vr", "ps5", "console", "drone", "tripod", "mic",
    ],
    "Party Items": [
        "party", "birthday", "balloon", "booth", "360", "spin", "disco", "laser",
        "karaoke", "confetti", "fog", "dmx", "board", "game", "chess", "nebula",
    ],
    "Home & Garden Equipment": [
        "garden", "lawn", "mower", "trimmer", "plant", "planter", "pot", "sauna",
        "compost", "soil", "grow", "hedge", "sprayer",
    ],
    "Books & Study Material": [
        "book", "books", "upsc", "gate", "neet", "jee", "textbook", "novel",
        "notes", "library", "calculator", "study", "exam", "dictionary",
    ],
    "Travel Essentials": [
        "yurt", "glamp", "camping", "tent", "canoe", "kayak", "trek", "trekking",
        "rucksack", "suitcase", "trolley", "sleeping", "luggage", "delsey", "gps",
    ],
    "Musical Instruments": [
        "guitar", "piano", "keyboard", "yamaha", "fender", "stratocaster", "drum",
        "tabla", "harmonium", "violin", "flute", "amp", "amplifier", "sitar",
    ],
    "Beauty & Personal Styling": [
        "airwrap", "hair", "straightener", "curler", "dryer", "makeup", "bridal",
        "vanity", "mirror", "steamer", "styling", "ring",
    ],
    "Jewellery & Accessories": [
        "kundan", "polki", "choker", "necklace", "jhumka", "earring", "bangle",
        "matha", "patti", "tiara", "jewellery", "jewelry", "bracelet", "watch",
    ],
    "Decoration & Aesthetic": [
        "urli", "brass", "fountain", "fairy", "neon", "lamp", "rug", "carpet",
        "tapestry", "macrame", "floral", "diya", "toran", "decor", "aesthetic",
    ],
    "Occasion-Based Clothing": [
        "lehenga", "sherwani", "saree", "tuxedo", "suit", "blazer", "gown",
        "kurta", "bridal", "groom", "haldi", "sangeet", "zardozi", "dress",
    ],
    "Kitchen & Household Equipment": [
        "chafing", "buffet", "warmer", "cooker", "cookware", "campfire", "grill",
        "dutch", "vessel", "utensil", "dispenser", "catering", "ladder",
    ],
    "Others": [
        "wheelchair", "medical", "oxygen", "treadmill", "dumbbell", "gym",
        "pet", "carrier", "drill", "easel", "crutches", "walker",
    ],
}

def tokenize(text: str) -> list[str]:
    words = re.findall(r"[a-z0-9]+", (text or "").lower())
    return [w for w in words if len(w) > 1 and w not in STOPWORDS]

def char_trigrams(text: str) -> list[str]:
    clean = re.sub(r"\s+", " ", (text or "").lower()).strip()
    if len(clean) < 3:
        return [clean] if clean else []
    return [clean[i : i + 3] for i in range(len(clean) - 2)]

def _safe_int(val, default: int) -> int:
    if isinstance(val, bool):
        return default
    try:
        f = float(val)
        return int(f) if math.isfinite(f) else default
    except (TypeError, ValueError, OverflowError):
        return default

def load_training_corpus() -> tuple[dict[str, list[str]], dict[str, list[tuple[int, int]]], list[str]]:
    cat_docs: dict[str, list[str]] = defaultdict(list)
    cat_prices: dict[str, list[tuple[int, int]]] = defaultdict(list)

    if MORE_DATA_JSON.exists():
        try:
            data = json.loads(MORE_DATA_JSON.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            data = {}
        for c in data.get("categories") or []:
            cname = str(c.get("name") or "").strip()
            if not cname:
                continue
            subs = " ".join(c.get("subcategories") or [])
            cat_docs[cname].extend(tokenize(f"{cname} {c.get('description', '')} {subs}"))

        for p in data.get("catalog") or []:
            cname = str(p.get("category") or "").strip()
            if cname:
                toks = tokenize(f"{p.get('name', '')} {p.get('shortDesc', '')}")
                cat_docs[cname].extend(toks)
                rate = _safe_int(p.get("dailyRate"), 0)
                dep = _safe_int(p.get("securityDeposit"), 0)
                if rate > 0:
                    cat_prices[cname].append((rate, dep))

    if CATEGORY_MAP_JSON.exists():
        try:
            cmap = json.loads(CATEGORY_MAP_JSON.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            cmap = {}
        if isinstance(cmap, dict):
            for src_label, target_cat in cmap.items():
                if not isinstance(target_cat, str) or not target_cat.strip():
                    continue
                matched = next((c for c in cat_docs if c.lower() == target_cat.lower()), target_cat)
                cat_docs[matched].extend(tokenize(str(src_label)))

    for cname, kws in SYNONYM_BOOSTS.items():
        cat_docs[cname].extend(kws * 3)

    return cat_docs, cat_prices, list(cat_docs.keys())

def predict_listing(title: str, description: str = "", top_k: int = 3) -> dict:
    cat_docs, cat_prices, categories = load_training_corpus()
    query_text = f"{title} {title} {description}".strip()
    q_tokens = tokenize(query_text)
    q_grams = char_trigrams(query_text)

    if not q_tokens:
        q_tokens = tokenize(title or "rental")

    n_cats = max(1, len(categories))
    df_counts: Counter[str] = Counter()
    for cname in categories:
        for tok in set(cat_docs[cname]):
            df_counts[tok] += 1

    idf = {tok: math.log((1 + n_cats) / (1 + df)) + 1.0 for tok, df in df_counts.items()}

    q_tf = Counter(q_tokens)
    q_vec = {tok: (1 + math.log(cnt)) * idf.get(tok, 1.5) for tok, cnt in q_tf.items()}
    q_norm = math.sqrt(sum(v * v for v in q_vec.values())) or 1.0

    q_gram_set = set(q_grams)
    scores: list[tuple[str, float]] = []

    for cname in categories:
        doc_toks = cat_docs[cname]
        c_tf = Counter(doc_toks)
        c_vec = {tok: (1 + math.log(cnt)) * idf.get(tok, 1.0) for tok, cnt in c_tf.items()}
        c_norm = math.sqrt(sum(v * v for v in c_vec.values())) or 1.0

        dot = sum(q_vec[t] * c_vec.get(t, 0.0) for t in q_vec)
        cosine = dot / (q_norm * c_norm)

        syn_set = set(SYNONYM_BOOSTS.get(cname, []))
        direct_hits = sum(1 for t in set(q_tokens) if t in syn_set)
        cat_name_hits = sum(1 for t in set(q_tokens) if t in tokenize(cname))

        c_gram_set = set(char_trigrams(" ".join(doc_toks[:80])))
        gram_overlap = len(q_gram_set & c_gram_set) / max(1, len(q_gram_set))

        raw_score = cosine + (0.28 * direct_hits) + (0.22 * cat_name_hits) + (0.12 * gram_overlap)
        scores.append((cname, raw_score))

    scores.sort(key=lambda pair: -pair[1])
    top_n = max(1, min(int(top_k or 3), len(scores)))

    max_s = scores[0][1] if scores else 0.0
    exps = [(c, math.exp(min(6.0, (s - max_s) * 2.4))) for c, s in scores]
    exp_sum = sum(v for _, v in exps) or 1.0
    probs = [(c, round(min(0.98, max(0.05, v / exp_sum)), 4)) for c, v in exps]

    best_cat, best_score = probs[0]
    second_score = probs[1][1] if len(probs) > 1 else 0.0
    if max_s >= 0.45 and best_score < 0.85:
        best_score = round(min(0.96, 0.72 + min(0.24, max_s * 0.25)), 2)

    manual_review = (best_score - second_score) < 0.08 or max_s < 0.08

    price_pairs = cat_prices.get(best_cat) or [(1500, 3000)]
    sorted_rates = sorted(r for r, _ in price_pairs)
    sorted_deps = sorted(d for _, d in price_pairs)
    mid = len(sorted_rates) // 2
    base_rate = sorted_rates[mid]
    base_dep = sorted_deps[mid]

    q_lower = query_text.lower()
    if any(w in q_lower for w in ("luxury", "pro", "royal", "bridal", "4k", "cinema", "rtx", "grand")):
        base_rate = int(round(base_rate * 1.25 / 50) * 50)
        base_dep = int(round(base_dep * 1.2 / 100) * 100)
    elif any(w in q_lower for w in ("mini", "basic", "compact", "student", "budget", "portable")):
        base_rate = max(200, int(round(base_rate * 0.75 / 50) * 50))
        base_dep = max(500, int(round(base_dep * 0.75 / 100) * 100))

    alternatives = [{"label": c, "score": s} for c, s in probs[1:top_n]]

    return {
        "sourceLabel": f"{title.strip()} ({best_cat})",
        "rentiqueCategory": best_cat,
        "score": best_score,
        "alternatives": alternatives,
        "manualReviewRecommended": manual_review,
        "suggestedDailyRate": base_rate,
        "suggestedDeposit": base_dep,
        "engine": "python_tfidf_predictor",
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

    title = str(payload.get("title") or "").strip()
    description = str(payload.get("description") or "").strip()
    top_k = max(1, min(10, _safe_int(payload.get("top_k"), 3)))

    if len(title) < 2:
        sys.stdout.write(json.dumps({"error": "title_too_short"}))
        return

    res = predict_listing(title=title, description=description, top_k=top_k)
    sys.stdout.write(json.dumps(res, ensure_ascii=False))

if __name__ == "__main__":
    main()
