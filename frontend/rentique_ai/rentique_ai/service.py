"""Standalone Flask service. Your backend calls it server-to-server with an API key. Never expose it or the key to the browser.

Endpoints (all JSON, header X-API-Key required except /health):
  GET  /health
  POST /v1/categorize/image     multipart field 'image' (+ optional form 'title','description')
  POST /v1/categorize/text      {"title","description"}
  POST /v1/corrections          {"title","description","suggested","confirmed","source"}   (owner feedback -> data/corrections.csv)
  POST /v1/demand/radar         {"events":[...]}  or {"events_csv_path": "data/events.csv"}
  POST /v1/recommend            {"catalogue":[...], "query","category",...}
  POST /v1/price/estimate       {"kind":"furniture|electronics","name",...}
"""
from __future__ import annotations
import csv, hmac, json, logging, math, threading
from datetime import datetime, timezone
from pathlib import Path
import pandas as pd
from flask import Flask, jsonify, request
from . import config, demand
from .categories import CATEGORIES

log = logging.getLogger("rentique_ai")
ALLOWED_IMG = {b"\xff\xd8\xff": "jpeg", b"\x89PNG": "png", b"RIFF": "webp"}
_lock = threading.Lock()

def sniff_image(b: bytes):
    for sig, kind in ALLOWED_IMG.items():
        if b.startswith(sig):
            if kind == "webp" and b[8:12] != b"WEBP": return None
            return kind
    return None

def _load(factory, label):
    try: return factory(), None
    except Exception as e:
        log.warning("%s unavailable: %s", label, e); return None, f"{label} unavailable: {type(e).__name__}"

def create_app(models_dir=None, api_key=None, category_map=None, data_dir=None) -> Flask:
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = config.max_upload_bytes()
    mdir = Path(models_dir or config.models_dir()); key = api_key if api_key is not None else config.api_key()
    ddir = Path(data_dir or config.ROOT / "data")
    cmap = category_map
    if cmap is None:
        p = config.category_map_path()
        cmap = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    from .text_classifier import TextCategorizer
    from .price import PriceEstimator
    S = {"text": _load(lambda: TextCategorizer(mdir, cmap), "text model"),
         "furniture": _load(lambda: PriceEstimator(mdir, "furniture"), "furniture price model"),
         "electronics": _load(lambda: PriceEstimator(mdir, "electronics"), "electronics price model")}
    def _img():
        from .image_classifier import ImageCategorizer
        return ImageCategorizer(mdir)
    S["image"] = _load(_img, "image model")

    @app.before_request
    def auth():
        if request.path == "/health": return None
        if not key: return jsonify(error="service_not_configured", detail="RENTIQUE_AI_API_KEY not set"), 503
        if not hmac.compare_digest(request.headers.get("X-API-Key", ""), key):
            return jsonify(error="unauthorized"), 401

    @app.errorhandler(413)
    def too_big(e): return jsonify(error="file_too_large", max_mb=config.max_upload_bytes() / 1048576), 413

    def unavailable(name):
        return jsonify(error="model_unavailable", detail=S[name][1] or "not loaded",
                       fallback="Let the owner choose the category manually."), 503

    @app.after_request
    def security_headers(resp):
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["X-Frame-Options"] = "DENY"
        resp.headers["Cache-Control"] = "no-store"
        return resp

    def clean_text(v, n=2000):
        return v.strip()[:n] if isinstance(v, str) else ""

    def csv_safe(v: str) -> str:
        return ("'" + v) if v and v[0] in ("=", "+", "-", "@", "\t", "\r") else v

    def json_obj():
        raw = request.get_json(silent=True)
        return raw if isinstance(raw, dict) else {}

    @app.get("/health")
    def health():
        return jsonify(status="ok", models={k: ("loaded" if v[0] else v[1]) for k, v in S.items()})

    @app.post("/v1/categorize/text")
    def cat_text():
        if not S["text"][0]: return unavailable("text")
        j = json_obj()
        title = clean_text(j.get("title"), 300)
        if len(title) < 2: return jsonify(error="invalid_input", detail="title (>=2 chars) required"), 400
        try:
            p = config.category_map_path()
            if p.exists():
                loaded_map = json.loads(p.read_text(encoding="utf-8"))
                if isinstance(loaded_map, dict):
                    S["text"][0].map = loaded_map
        except Exception as e:
            log.warning("Could not refresh category_map: %s", e)
        try:
            raw_k = j.get("top_k", 3)
            if isinstance(raw_k, bool):
                raise ValueError("top_k must be integer")
            top_k = min(max(int(raw_k), 1), 10)
        except (TypeError, ValueError):
            return jsonify(error="invalid_input", detail="top_k must be an integer"), 400
        try:
            return jsonify(S["text"][0].predict(title, clean_text(j.get("description")), top_k=top_k))
        except Exception as e:
            log.exception("Text prediction failed: %s", e)
            return jsonify(error="prediction_failed", detail=f"prediction error: {type(e).__name__}", fallback="Let the owner choose the category manually."), 500

    @app.post("/v1/categorize/image")
    def cat_image():
        f = request.files.get("image")
        if not f: return jsonify(error="invalid_input", detail="multipart field 'image' required"), 400
        data = f.read()
        if not data: return jsonify(error="invalid_input", detail="empty file"), 400
        kind = sniff_image(data)
        if kind is None: return jsonify(error="unsupported_image", detail="only JPEG, PNG, WEBP accepted"), 415
        out = {"image_format": kind, "image": None, "text": None, "image_error": None}
        if S["image"][0]:
            try: out["image"] = S["image"][0].predict(data)
            except Exception as e: out["image_error"] = f"could not decode image: {type(e).__name__}"
        else: out["image_error"] = S["image"][1]
        if S["text"][0] and clean_text(request.form.get("title")):
            try:
                out["text"] = S["text"][0].predict(clean_text(request.form.get("title"), 300), clean_text(request.form.get("description")))
            except Exception as e:
                log.warning("Text fallback failed on image upload: %s", e)
        if out["image"] is None and out["text"] is None:
            return jsonify(error="model_unavailable", detail=out["image_error"], fallback="Let the owner choose the category manually."), 503
        out["note"] = "Suggestions only. The owner confirms the category; existing approval rules still apply."
        return jsonify(out)

    @app.post("/v1/corrections")
    def corrections():
        j = json_obj()
        conf = clean_text(j.get("confirmed"), 100)
        if conf not in CATEGORIES: return jsonify(error="invalid_input", detail="confirmed must be a Rentique category", allowed=CATEGORIES), 400
        ddir.mkdir(parents=True, exist_ok=True); p = ddir / "corrections.csv"
        with _lock:
            new = not p.exists()
            with open(p, "a", newline="", encoding="utf-8") as f:
                w = csv.writer(f)
                if new: w.writerow(["ts", "title", "description", "suggested", "confirmed", "source"])
                w.writerow([
                    datetime.now(timezone.utc).isoformat(),
                    csv_safe(clean_text(j.get("title"), 300)),
                    csv_safe(clean_text(j.get("description"))),
                    csv_safe(clean_text(j.get("suggested"), 100)),
                    csv_safe(conf),
                    csv_safe(clean_text(j.get("source"), 20)),
                ])
        return jsonify(status="saved", note="Used as labelled data only when you retrain.")

    @app.post("/v1/demand/radar")
    def radar():
        j = json_obj()
        ev = j.get("events")
        if not isinstance(ev, list) or not all(isinstance(x, dict) for x in ev):
            return jsonify(error="invalid_input", detail="events: list of event objects required"), 400
        if len(ev) > 200000: return jsonify(error="too_many_events"), 413
        try: df = pd.DataFrame(ev)
        except Exception: return jsonify(error="invalid_input"), 400
        if len(df) and not {"ts", "event_type"} <= set(df.columns):
            return jsonify(error="invalid_input", detail="each event needs ts and event_type"), 400
        try:
            raw_w = j.get("window_days", 14)
            if isinstance(raw_w, bool):
                raise ValueError("window_days must be integer")
            window_days = int(raw_w)
            if window_days < 1 or window_days > 365:
                raise ValueError("window_days out of range")
        except (TypeError, ValueError):
            return jsonify(error="invalid_input", detail="window_days must be an integer between 1 and 365"), 400
        try:
            return jsonify(demand.radar(df if len(df) else pd.DataFrame(columns=["ts", "event_type"]), window_days))
        except ValueError as e:
            return jsonify(error="invalid_input", detail=f"invalid demand payload: {type(e).__name__}"), 400
        except Exception as e:
            log.exception("Demand radar failed: %s", e)
            return jsonify(error="radar_failed", detail=f"radar error: {type(e).__name__}"), 500

    @app.post("/v1/recommend")
    def recommend():
        from .recommender import Recommender
        j = json_obj()
        cat = j.get("catalogue")
        if not isinstance(cat, list) or not all(isinstance(x, dict) for x in cat):
            return jsonify(error="invalid_input", detail="catalogue: list of listing objects required"), 400
        if len(cat) > 50000: return jsonify(error="catalogue_too_large"), 413
        keys = ("query", "category", "occasion", "location", "budget_per_day", "start", "end", "delivery")
        args = {k: j.get(k) for k in keys}
        if (args["start"] is None) != (args["end"] is None): return jsonify(error="invalid_input", detail="give both start and end"), 400
        try:
            if args["start"]:
                s_ts, e_ts = pd.Timestamp(args["start"]), pd.Timestamp(args["end"])
                if pd.isna(s_ts) or pd.isna(e_ts) or s_ts > e_ts:
                    raise ValueError("invalid date range")
            if args["budget_per_day"] is not None:
                args["budget_per_day"] = float(args["budget_per_day"])
                if not math.isfinite(args["budget_per_day"]):
                    raise ValueError("non-finite budget")
            raw_k = j.get("top_k", 10)
            if isinstance(raw_k, bool):
                raise ValueError("top_k must be integer")
            top_k = max(1, min(int(raw_k), 50))
        except Exception: return jsonify(error="invalid_input", detail="bad date, budget, or top_k"), 400
        try:
            return jsonify(Recommender(pd.DataFrame(cat)).recommend(top_k=top_k, **args))
        except ValueError as e:
            return jsonify(error="invalid_input", detail=f"invalid recommendation input: {type(e).__name__}"), 400
        except Exception as e:
            log.exception("Recommender failed: %s", e)
            return jsonify(error="recommendation_failed", detail=f"recommendation error: {type(e).__name__}"), 500

    @app.post("/v1/price/estimate")
    def price_est():
        j = json_obj()
        kind = j.get("kind")
        if kind not in ("furniture", "electronics"): return jsonify(error="invalid_input", detail="kind must be furniture|electronics"), 400
        if not S[kind][0]: return unavailable(kind)
        name = clean_text(j.get("name"), 300)
        if len(name) < 2: return jsonify(error="invalid_input", detail="name required"), 400
        def _num(k):
            v = j.get(k)
            if v is None:
                return None
            if isinstance(v, bool):
                raise ValueError("boolean not allowed")
            f = float(v)
            if not math.isfinite(f):
                raise ValueError("non-finite number")
            return f
        try:
            return jsonify(S[kind][0].estimate(name, clean_text(j.get("brand"), 100), _num("rate"), _num("n_rate"), _num("delivery")))
        except (TypeError, ValueError): return jsonify(error="invalid_input", detail="numeric fields must be finite numbers"), 400

    return app
