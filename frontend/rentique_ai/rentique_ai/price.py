"""EXPERIMENTAL RETAIL-price estimators (furniture, electronics). NOT rental prices.

Furniture currency is unverified (jumia.com.eg => probably EGP). Electronics are INR (amazon.in).
Targets are log(price); metrics are reported in original currency units.
"""
from __future__ import annotations
import re
from pathlib import Path
import joblib, numpy as np, pandas as pd
from scipy.sparse import hstack, csr_matrix
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, median_absolute_error
from sklearn.model_selection import GroupKFold

DISCLAIMER = "Retail-price estimate from scraped catalogue data. Not a rental price."

def parse_money(s):
    if pd.isna(s): return np.nan
    t = re.sub(r"[^\d.]", "", str(s).replace(",", ""))
    return float(t) if t else np.nan

def prep_furniture(df: pd.DataFrame) -> pd.DataFrame:
    d = df.drop_duplicates().copy()
    d["price"] = pd.to_numeric(d["price"], errors="coerce")
    d = d[d.price > 0].dropna(subset=["price"])
    d["name"] = d["furniture"].astype(str).str.strip().str.lower()
    d["brand"] = d["type"].astype(str).str.strip().str.lower()
    rate_num = pd.to_numeric(d["rate"], errors="coerce")
    d["rated"] = (rate_num.fillna(0) > 0).astype(int)   # rate==0 treated as 'unrated', not zero stars
    d["rate_f"] = rate_num.where(rate_num > 0, np.nan)
    d["delivery"] = pd.to_numeric(d["delivery"], errors="coerce")
    d["group"] = d["name"]
    d["text"] = d["name"] + " brand_" + d["brand"].str.replace(r"\W+", "_", regex=True)
    d["target"] = d["price"]
    return d.reset_index(drop=True)

def prep_electronics(df: pd.DataFrame) -> pd.DataFrame:
    d = df.copy()
    d["actual"] = d["actual_price"].map(parse_money)           # list price; discount_price excluded (leakage)
    d = d.dropna(subset=["actual"]); d = d[d.actual > 0]
    d["name"] = d["name"].astype(str).str.strip().str.lower()
    d = d.drop_duplicates(subset=["name", "actual"])
    d["rate_f"] = pd.to_numeric(d["ratings"], errors="coerce")
    d["n_rate"] = pd.to_numeric(d["no_of_ratings"].astype(str).str.replace(",", ""), errors="coerce")
    d["delivery"] = np.nan
    d["rated"] = d.rate_f.notna().astype(int)
    d["group"] = d["name"]
    d["text"] = d["name"]
    d["target"] = d["actual"]
    return d.reset_index(drop=True)

class _Reg:
    def __init__(self, numeric):
        self.numeric = numeric
        self.tf = TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True)
        self.ch = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), min_df=3, sublinear_tf=True, max_features=30000)
        self.r = Ridge(alpha=1.0)

    def _num(self, d):
        return csr_matrix(np.nan_to_num(d[self.numeric].astype(float).values, nan=0.0))

    def _x(self, d, fit):
        f = (lambda v, t: v.fit_transform(t)) if fit else (lambda v, t: v.transform(t))
        return hstack([f(self.tf, d.text), f(self.ch, d.text), self._num(d)]).tocsr()

    def fit(self, d):
        self.r.fit(self._x(d, True), np.log(d.target.values)); return self

    def predict(self, d):
        return np.exp(self.r.predict(self._x(d, False)))

def evaluate(d: pd.DataFrame, numeric, n_splits=5) -> dict:
    splits = min(n_splits, int(d.group.nunique())) if len(d) else 0
    if len(d) < 200 or splits < 2:
        return {"status": "insufficient_data", "rows": int(len(d))}
    pred, base, true = np.zeros(len(d)), np.zeros(len(d)), d.target.values
    for tr, te in GroupKFold(n_splits=splits).split(d, groups=d.group):
        m = _Reg(numeric).fit(d.iloc[tr]); pred[te] = m.predict(d.iloc[te])
        base[te] = np.median(true[tr])
    mape = lambda p: float(np.median(np.abs(p - true) / true))
    return {"status": "ok", "rows": int(len(d)), "method": f"GroupKFold({splits}) by product name",
            "model": {"MAE": float(mean_absolute_error(true, pred)), "MedAE": float(median_absolute_error(true, pred)),
                      "median_abs_pct_error": mape(pred)},
            "baseline_median_price": {"MAE": float(mean_absolute_error(true, base)),
                                      "MedAE": float(median_absolute_error(true, base)), "median_abs_pct_error": mape(base)},
            "price_median": float(np.median(true)), "disclaimer": DISCLAIMER}

SPECS = {
    "furniture": {"prep": prep_furniture, "numeric": ["rated", "rate_f", "delivery"], "currency": "EGP (unverified)"},
    "electronics": {"prep": prep_electronics, "numeric": ["rated", "rate_f", "n_rate"], "currency": "INR"},
}

def train_and_save(kind, csv_path, models_dir):
    spec = SPECS[kind]
    d = spec["prep"](pd.read_csv(csv_path))
    rep = evaluate(d, spec["numeric"])
    m = _Reg(spec["numeric"]).fit(d)
    lo, hi = np.quantile(d.target, [0.01, 0.99])
    Path(models_dir).mkdir(parents=True, exist_ok=True)
    joblib.dump({"model": m, "currency": spec["currency"], "range": (float(lo), float(hi)),
                 "eval": rep, "kind": kind}, Path(models_dir) / f"price_{kind}.joblib")
    return rep

class PriceEstimator:
    def __init__(self, models_dir, kind):
        self.b = joblib.load(Path(models_dir) / f"price_{kind}.joblib"); self.kind = kind

    def estimate(self, name, brand="", rate=None, n_rate=None, delivery=None) -> dict:
        has_rate = rate is not None and float(rate) > 0
        row = pd.DataFrame([{"text": f"{name} brand_{brand}".lower().strip() if self.kind == "furniture" else str(name).lower(),
                             "rated": int(has_rate), "rate_f": float(rate) if has_rate else np.nan,
                             "delivery": delivery, "n_rate": n_rate}])
        for c in self.b["model"].numeric:
            if c not in row: row[c] = np.nan
        p = float(self.b["model"].predict(row)[0])
        lo, hi = self.b["range"]
        ev = self.b["eval"]
        return {"estimated_retail_price": round(p, 2), "currency": self.b["currency"],
                "kind": "retail_price_estimate", "is_rental_price": False,
                "outside_training_range": bool(p < lo or p > hi),
                "typical_error_median_pct": round(ev["model"]["median_abs_pct_error"] * 100, 1) if ev.get("status") == "ok" else None,
                "disclaimer": DISCLAIMER}
