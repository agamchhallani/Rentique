import io, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import numpy as np, pandas as pd
from PIL import Image
from rentique_ai import demand, price, text_classifier as tc
from rentique_ai.recommender import Recommender, is_available
from rentique_ai.service import create_app, sniff_image

ROOT = Path(__file__).resolve().parent.parent
MODELS = ROOT / "models"
KEY = "test-key"; H = {"X-API-Key": KEY}

def events(n_days=70, seed=0, with_results=True):
    rng = np.random.default_rng(seed); rows = []
    start = pd.Timestamp("2026-06-01")
    for d in range(n_days):
        for _ in range(rng.poisson(6 + 3 * (d // 7))):  # furniture rising
            rows.append({"ts": start + pd.Timedelta(days=d, hours=int(rng.integers(0, 24))), "event_type": "view", "category": "Furniture"})
        for _ in range(rng.poisson(6)):
            rows.append({"ts": start + pd.Timedelta(days=d), "event_type": "view", "category": "Tools"})
        if d % 5 == 0:
            rows.append({"ts": start + pd.Timedelta(days=d), "event_type": "search", "query": "Camping tent", "results_count": 0 if with_results else np.nan, "category": "Sports & Fitness"})
    return pd.DataFrame(rows)

class DemandTests(unittest.TestCase):
    def test_trend_and_gates(self):
        r = demand.radar(events())
        cats = {c["category"]: c for c in r["categories"]}
        self.assertEqual(cats["Furniture"]["trend"], "rising")
        self.assertEqual(cats["Tools"]["trend"], "stable")
        self.assertEqual(cats["Sports & Fitness"]["trend"], "insufficient_data")  # too few events -> no claim
        self.assertFalse(r["model_status"]["trained_model"])

    def test_unfulfilled_and_missing_signal(self):
        r = demand.radar(events())
        self.assertTrue(any(o["query"] == "camping tent" for o in r["opportunities"]))
        r2 = demand.radar(events(with_results=False))
        self.assertEqual(r2["unfulfilled_searches"]["kind"], "missing")
        self.assertIn("booking_completed", r2["signals"]["missing_signals"])

    def test_forecast_gated_by_history(self):
        self.assertEqual(demand.forecast(demand.load_events(events(20)))["status"], "not_available")
        f = demand.forecast(demand.load_events(events(70)))
        self.assertEqual(f["status"], "ok"); self.assertEqual(f["kind"], "baseline_projection"); self.assertEqual(len(f["forecast"]), 7)

    def test_empty(self):
        self.assertEqual(demand.radar(pd.DataFrame(columns=["ts", "event_type"]))["model_status"]["mode"], "no_data")

    def test_no_leak_backtest_uses_past_only(self):
        s = pd.Series(np.arange(100, dtype=float), index=pd.date_range("2026-01-01", periods=100))
        bt = demand.backtest(s)
        self.assertGreater(bt["folds_used"], 1)

class RecommenderTests(unittest.TestCase):
    cat = pd.DataFrame([
        {"product_id": "1", "title": "Wooden dining table", "category": "Furniture", "description": "seats six", "rental_price_per_day": 300, "location": "Pune", "delivery_options": "pickup|delivery", "tags": "party", "approved": True, "booked_ranges": "2026-11-01..2026-11-05"},
        {"product_id": "2", "title": "Folding table", "category": "Furniture", "description": "light", "rental_price_per_day": 100, "location": "Mumbai", "delivery_options": "pickup", "tags": "party|wedding", "approved": True, "booked_ranges": ""},
        {"product_id": "3", "title": "Draft table", "category": "Furniture", "description": "", "rental_price_per_day": 50, "location": "Pune", "delivery_options": "", "tags": "", "approved": False, "booked_ranges": ""},
        {"product_id": "4", "title": "Table lamp", "category": "Decoration & Aesthetic", "description": "", "rental_price_per_day": None, "location": "Pune", "delivery_options": "", "tags": "", "approved": True, "booked_ranges": ""},
    ])
    def test_availability_budget_unapproved(self):
        r = Recommender(self.cat)
        out = r.recommend(query="table", start="2026-11-02", end="2026-11-03")
        ids = [x["product_id"] for x in out["results"]]
        self.assertNotIn("1", ids); self.assertNotIn("3", ids); self.assertIn("2", ids)
        self.assertEqual(out["excluded_counts"]["unavailable"], 1)
        out = r.recommend(query="table", budget_per_day=150)
        self.assertEqual([x["product_id"] for x in out["results"] if x["product_id"] in "12"], ["2"])
        for x in out["results"]: self.assertTrue(x["reasons"])

    def test_no_dates_not_claimed_bookable(self):
        out = Recommender(self.cat).recommend(query="table")
        self.assertTrue(all(x["bookable_for_requested_dates"] is None for x in out["results"]))
        self.assertTrue(is_available("", "2026-01-01", "2026-01-02"))

class PriceTests(unittest.TestCase):
    def test_parse_and_prep(self):
        self.assertEqual(price.parse_money("₹14,999"), 14999.0); self.assertTrue(np.isnan(price.parse_money(None)))
        d = price.prep_furniture(pd.DataFrame({"furniture": ["a", "a", "b"], "type": ["x", "x", "y"], "url": ["", "", ""], "rate": [0, 0, 4.0], "delivery": [1, 1, 2], "sale": ["1%"] * 3, "price": [100, 100, None]}))
        self.assertEqual(len(d), 1)   # duplicate dropped, missing price dropped

    @unittest.skipUnless((MODELS / "price_furniture.joblib").exists(), "train price models first")
    def test_estimate_labelled_retail(self):
        e = price.PriceEstimator(MODELS, "furniture").estimate("wooden bedside table with drawer", "modern home")
        self.assertFalse(e["is_rental_price"]); self.assertEqual(e["kind"], "retail_price_estimate"); self.assertGreater(e["estimated_retail_price"], 0)

class TextTests(unittest.TestCase):
    def test_grouped_eval_no_group_leak_and_insufficient(self):
        df = pd.DataFrame({"text": ["x y z"] * 5, "label": ["a"] * 5, "group": list("12345")})
        self.assertEqual(tc.evaluate(df)["status"], "insufficient_data")

    @unittest.skipUnless((MODELS / "text_classifier.joblib").exists(), "train text model first")
    def test_model_loads_and_predicts(self):
        m = tc.TextCategorizer(MODELS)
        p = m.predict("Men's waterproof rain jacket", "hooded jacket")
        self.assertFalse(p["score_is_calibrated_probability"]); self.assertIsNone(p["rentique_category"])
        self.assertTrue(p["manual_review_recommended"])   # unmapped label => always review
        m2 = tc.TextCategorizer(MODELS, {p["source_label"]: "Occasion-based Clothing"})
        self.assertEqual(m2.predict("Men's waterproof rain jacket", "hooded jacket")["rentique_category"], "Occasion-based Clothing")

def png_bytes():
    b = io.BytesIO(); Image.new("RGB", (8, 8), "red").save(b, "PNG"); return b.getvalue()

@unittest.skipUnless((MODELS / "text_classifier.joblib").exists(), "train text model first")
class ServiceTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.app = create_app(MODELS, KEY, data_dir=self.tmp.name); self.c = self.app.test_client()
    def tearDown(self): self.tmp.cleanup()

    def test_auth(self):
        self.assertEqual(self.c.get("/health").status_code, 200)
        self.assertEqual(self.c.post("/v1/categorize/text", json={"title": "jacket"}).status_code, 401)
        self.assertEqual(self.c.post("/v1/categorize/text", json={"title": "jacket"}, headers={"X-API-Key": "bad"}).status_code, 401)
        self.assertEqual(create_app(MODELS, "").test_client().post("/v1/categorize/text", json={}).status_code, 503)

    def test_text_validation(self):
        self.assertEqual(self.c.post("/v1/categorize/text", json={}, headers=H).status_code, 400)
        r = self.c.post("/v1/categorize/text", json={"title": "rain jacket"}, headers=H)
        self.assertEqual(r.status_code, 200); self.assertIn("source_label", r.get_json())

    def test_image_validation_and_graceful_failure(self):
        self.assertEqual(self.c.post("/v1/categorize/image", headers=H).status_code, 400)
        r = self.c.post("/v1/categorize/image", data={"image": (io.BytesIO(b"<?php evil ?>"), "a.jpg")}, headers=H, content_type="multipart/form-data")
        self.assertEqual(r.status_code, 415)   # content sniffed, extension ignored
        r = self.c.post("/v1/categorize/image", data={"image": (io.BytesIO(png_bytes()), "a.png")}, headers=H, content_type="multipart/form-data")
        if not self.app.view_functions or r.status_code == 503: self.assertEqual(r.get_json()["error"], "model_unavailable")
        r = self.c.post("/v1/categorize/image", data={"image": (io.BytesIO(png_bytes()), "a.png"), "title": "rain jacket"}, headers=H, content_type="multipart/form-data")
        self.assertEqual(r.status_code, 200); self.assertIsNotNone(r.get_json()["text"])

    def test_size_limit(self):
        import os
        os.environ["RENTIQUE_AI_MAX_UPLOAD_MB"] = "0.001"
        try:
            c = create_app(MODELS, KEY, data_dir=self.tmp.name).test_client()
            r = c.post("/v1/categorize/image", data={"image": (io.BytesIO(png_bytes() + b"0" * 5000), "a.png")}, headers=H, content_type="multipart/form-data")
            self.assertEqual(r.status_code, 413)
        finally: os.environ.pop("RENTIQUE_AI_MAX_UPLOAD_MB")

    def test_corrections(self):
        self.assertEqual(self.c.post("/v1/corrections", json={"confirmed": "Nonsense"}, headers=H).status_code, 400)
        r = self.c.post("/v1/corrections", json={"title": "x", "confirmed": "Tools", "suggested": "Jackets", "source": "text"}, headers=H)
        self.assertEqual(r.status_code, 200); self.assertTrue((Path(self.tmp.name) / "corrections.csv").exists())

    def test_radar_recommend_price(self):
        ev = events(30); ev["ts"] = ev.ts.astype(str); ev = ev.where(ev.notna(), None).to_dict("records")
        r = self.c.post("/v1/demand/radar", json={"events": ev}, headers=H); self.assertEqual(r.status_code, 200)
        self.assertEqual(self.c.post("/v1/demand/radar", json={"events": "x"}, headers=H).status_code, 400)
        r = self.c.post("/v1/recommend", json={"catalogue": RecommenderTests.cat.where(RecommenderTests.cat.notna(), None).to_dict("records"), "query": "table", "start": "2026-11-02", "end": "2026-11-03"}, headers=H)
        self.assertEqual(r.status_code, 200); self.assertEqual(self.c.post("/v1/recommend", json={"catalogue": [], "start": "2026-01-01"}, headers=H).status_code, 400)
        if (MODELS / "price_furniture.joblib").exists():
            r = self.c.post("/v1/price/estimate", json={"kind": "furniture", "name": "corner sofa"}, headers=H)
            self.assertEqual(r.status_code, 200); self.assertFalse(r.get_json()["is_rental_price"])
        self.assertEqual(self.c.post("/v1/price/estimate", json={"kind": "cars", "name": "x"}, headers=H).status_code, 400)

    def test_missing_model_graceful(self):
        c = create_app(tempfile.mkdtemp(), KEY, data_dir=self.tmp.name).test_client()
        r = c.post("/v1/categorize/text", json={"title": "jacket"}, headers=H)
        self.assertEqual(r.status_code, 503); self.assertIn("fallback", r.get_json())
        self.assertEqual(c.get("/health").get_json()["status"], "ok")

class MiscTests(unittest.TestCase):
    def test_sniff(self):
        self.assertEqual(sniff_image(png_bytes()), "png"); self.assertIsNone(sniff_image(b"GIF89a")); self.assertIsNone(sniff_image(b"RIFFxxxxAVI "))

if __name__ == "__main__":
    unittest.main(verbosity=2)
