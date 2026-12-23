"""Text category classifier: TF-IDF (word + char n-grams) + Logistic Regression.

Trains on ANY labelled CSV with columns title, description, category (+ optional group).
Scores are raw model scores (softmax of a linear model) and are NOT calibrated probabilities.
"""
from __future__ import annotations
from pathlib import Path
import joblib, numpy as np, pandas as pd
from scipy.sparse import hstack
from sklearn.dummy import DummyClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, classification_report
from sklearn.model_selection import StratifiedGroupKFold

MODEL_FILE = "text_classifier.joblib"
MIN_ITEMS_PER_CLASS = 2  # a class needs >=2 distinct groups to be evaluated at all

def _clean_part(v) -> str:
    return "" if v is None or (isinstance(v, float) and np.isnan(v)) else str(v)

def make_text(title, description="") -> str:
    return f"{_clean_part(title)} . {_clean_part(description)}".strip().lower()

class _Model:
    def __init__(self):
        self.w = TfidfVectorizer(ngram_range=(1, 2), min_df=1, sublinear_tf=True, strip_accents="unicode")
        self.c = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), min_df=2, sublinear_tf=True)
        self.clf = LogisticRegression(C=20, max_iter=2000, class_weight="balanced")

    def _x(self, texts, fit=False):
        if fit:
            return hstack([self.w.fit_transform(texts), self.c.fit_transform(texts)]).tocsr()
        return hstack([self.w.transform(texts), self.c.transform(texts)]).tocsr()

    def fit(self, texts, y):
        self.clf.fit(self._x(texts, True), y); return self

    def predict_proba(self, texts):
        return self.clf.predict_proba(self._x(texts))

    @property
    def classes_(self):
        return self.clf.classes_

def load_labelled(csv_path, title="title", desc="description", label="category", group=None) -> pd.DataFrame:
    df = csv_path.copy() if isinstance(csv_path, pd.DataFrame) else pd.read_csv(csv_path)
    descs = df[desc] if desc in df else [""] * len(df)
    lbls = df[label].where(df[label].notna(), "").astype(str).str.strip()
    out = pd.DataFrame({
        "text": [make_text(t, d) for t, d in zip(df[title], descs)],
        "label": lbls,
        "group": df[group].astype(str) if (group and group in df) else df.index.astype(str),
    })
    return out[(out.text.str.len() > 3) & (out.label != "")].reset_index(drop=True)

def evaluate(df: pd.DataFrame, n_splits=5, seed=42) -> dict:
    """Grouped, stratified cross-validation (a product/group never appears in train and test)."""
    counts = df.groupby("label")["group"].nunique()
    eligible = counts[counts >= MIN_ITEMS_PER_CLASS].index
    d = df[df.label.isin(eligible)].reset_index(drop=True)
    skipped = {k: int(v) for k, v in counts[counts < MIN_ITEMS_PER_CLASS].items()}
    if d.label.nunique() < 2 or len(d) < 20:
        return {"status": "insufficient_data", "skipped_classes": skipped, "rows": int(len(d))}
    effective_splits = min(n_splits, int(d.groupby("label")["group"].nunique().min()), int(d.group.nunique())) if len(d) else 0
    if effective_splits < 2:
        return {"status": "insufficient_data", "skipped_classes": skipped, "rows": int(len(d))}
    sgkf = StratifiedGroupKFold(n_splits=effective_splits, shuffle=True, random_state=seed)
    y_true, y_pred, y_base = [], [], []
    for tr, te in sgkf.split(d.text, d.label, d.group):
        tr_d, te_d = d.iloc[tr], d.iloc[te]
        m = _Model().fit(tr_d.text, tr_d.label)
        y_pred += list(m.classes_[m.predict_proba(te_d.text).argmax(1)])
        dm = DummyClassifier(strategy="most_frequent").fit(tr_d.text, tr_d.label)
        y_base += list(dm.predict(te_d.text)); y_true += list(te_d.label)
    rep = classification_report(y_true, y_pred, output_dict=True, zero_division=0)
    return {
        "status": "ok", "method": f"StratifiedGroupKFold(n_splits={effective_splits}), out-of-fold predictions",
        "rows": int(len(d)), "groups": int(d.group.nunique()), "classes": int(d.label.nunique()),
        "skipped_classes_too_few_groups": skipped,
        "model": {"accuracy": accuracy_score(y_true, y_pred),
                  "macro_f1": f1_score(y_true, y_pred, average="macro", zero_division=0)},
        "baseline_most_frequent": {"accuracy": accuracy_score(y_true, y_base),
                                   "macro_f1": f1_score(y_true, y_base, average="macro", zero_division=0)},
        "per_class": {k: {m: round(v[m], 4) for m in ("precision", "recall", "f1-score")} | {"support": int(v["support"])}
                      for k, v in rep.items() if k not in ("accuracy", "macro avg", "weighted avg")},
    }

def train_and_save(df: pd.DataFrame, models_dir, meta: dict | None = None) -> Path:
    m = _Model().fit(df.text, df.label)
    models_dir = Path(models_dir); models_dir.mkdir(parents=True, exist_ok=True)
    p = models_dir / MODEL_FILE
    joblib.dump({"model": m, "meta": meta or {}, "n_train": int(len(df))}, p)
    return p

class TextCategorizer:
    def __init__(self, models_dir, category_map: dict | None = None,
                 review_below=0.5, review_margin=0.15):
        blob = joblib.load(Path(models_dir) / MODEL_FILE)
        self.m, self.meta, self.n_train = blob["model"], blob.get("meta", {}), blob["n_train"]
        self.map = category_map or {}
        self.review_below, self.review_margin = review_below, review_margin

    def predict(self, title, description="", top_k=3) -> dict:
        k = max(1, int(top_k or 1))
        p = self.m.predict_proba([make_text(title, description)])[0]
        idx = np.argsort(-p)[:k]
        alts = [{"label": str(self.m.classes_[i]), "score": round(float(p[i]), 4)} for i in idx]
        top = alts[0]
        margin = top["score"] - (alts[1]["score"] if len(alts) > 1 else 0)
        mapped = self.map.get(top["label"])
        return {
            "source_label": top["label"], "rentique_category": mapped,  # None unless YOU mapped it
            "score": top["score"], "score_is_calibrated_probability": False,
            "alternatives": alts[1:],
            "manual_review_recommended": bool(top["score"] < self.review_below or margin < self.review_margin or mapped is None),
            "model_info": {"type": "tfidf+logreg", "n_train": self.n_train, **self.meta},
        }
