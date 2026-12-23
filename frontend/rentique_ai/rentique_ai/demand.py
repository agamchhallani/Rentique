"""Demand Radar. Works ONLY from events you record. Nothing is invented.

Event table columns (CSV/DataFrame):
  ts (ISO datetime, required), event_type (required), category (optional), location (optional),
  query (optional), results_count (optional, for 'search'), product_id (optional)
event_type values: search, view, wishlist, rental_request, booking_completed

Outputs are labelled by kind:  observed | rule_based_score | baseline_projection | missing
"""
from __future__ import annotations
import numpy as np, pandas as pd

WEIGHTS = {"search": 1.0, "view": 0.5, "wishlist": 2.0, "rental_request": 4.0, "booking_completed": 6.0}  # editable, NOT learned
MIN_EVENTS_PER_WINDOW = 10   # below this a category is "insufficient_data" (no trend claim)
FORECAST_MIN_DAYS = 56       # 8 weeks of history before any projection is shown

def load_events(df: pd.DataFrame) -> pd.DataFrame:
    d = df.copy()
    d["ts"] = pd.to_datetime(d["ts"], errors="coerce", utc=True).dt.tz_localize(None)
    d = d.dropna(subset=["ts"])
    d = d[d.event_type.isin(WEIGHTS)]
    for c in ("category", "location", "query"):
        if c not in d: d[c] = None
    if "results_count" not in d: d["results_count"] = np.nan
    return d.reset_index(drop=True)

def availability(ev: pd.DataFrame) -> dict:
    """What can/can't be computed from the data actually present."""
    have = {t: int((ev.event_type == t).sum()) for t in WEIGHTS}
    return {"events_by_type": have,
            "missing_signals": [t for t, n in have.items() if n == 0],
            "has_results_count": bool(ev.results_count.notna().any()),
            "has_location": bool(ev.location.notna().any()), "has_category": bool(ev.category.notna().any())}

def _naive_ts(val):
    ts = pd.Timestamp(val)
    return ts.tz_localize(None) if (pd.notna(ts) and ts.tzinfo is not None) else ts

def freshness(ev: pd.DataFrame, now=None) -> dict:
    if ev.empty: return {"status": "no_data"}
    now_ts = _naive_ts(now) if now is not None else _naive_ts(pd.Timestamp.utcnow())
    last = ev.ts.max()
    return {"first_event": str(ev.ts.min()), "last_event": str(last),
            "age_hours": round((now_ts - last).total_seconds() / 3600, 1), "history_days": int((last - ev.ts.min()).days)}

def category_scores(ev: pd.DataFrame, window_days=14, now=None) -> pd.DataFrame:
    """Compare the last window with the previous window, per category. Kind = rule_based_score."""
    if ev.empty: return pd.DataFrame()
    window_days = max(1, int(window_days or 14))
    now_ts = _naive_ts(now) if now is not None else ev.ts.max()
    cur0, prev0 = now_ts - pd.Timedelta(days=window_days), now_ts - pd.Timedelta(days=2 * window_days)
    e = ev.dropna(subset=["category"]).copy(); e["w"] = e.event_type.map(WEIGHTS)
    rows = []
    for cat, g in e.groupby("category"):
        cur, prev = g[(g.ts > cur0) & (g.ts <= now_ts)], g[(g.ts > prev0) & (g.ts <= cur0)]
        sc, sp = float(cur.w.sum()), float(prev.w.sum())
        n_c, n_p = len(cur), len(prev)
        if n_c < MIN_EVENTS_PER_WINDOW or n_p < MIN_EVENTS_PER_WINDOW:
            trend, change = "insufficient_data", None
        elif sp <= 0:
            trend, change = ("rising" if sc > 0 else "stable"), (1.0 if sc > 0 else 0.0)
        else:
            change = (sc - sp) / sp
            trend = "rising" if change > 0.2 else "falling" if change < -0.2 else "stable"
        rows.append({"category": cat, "score_current": round(sc, 1), "score_previous": round(sp, 1),
                     "events_current": n_c, "events_previous": n_p,
                     "change_pct": None if change is None else round(change * 100, 1), "trend": trend,
                     "bookings_current": int((cur.event_type == "booking_completed").sum()),
                     "kind": "rule_based_score",
                     "explanation": f"Weighted events {n_p}->{n_c} ({', '.join(f'{k}={v}' for k, v in WEIGHTS.items())}); "
                                    + ("too few events to call a trend." if trend == "insufficient_data" else f"change {change*100:+.0f}% vs previous {window_days} days.")})
    if not rows:
        return pd.DataFrame()
    return pd.DataFrame(rows).sort_values("score_current", ascending=False).reset_index(drop=True)

def unfulfilled_searches(ev: pd.DataFrame, top=20, since_days=30) -> pd.DataFrame:
    """Searches that recorded results_count == 0. Empty (with reason) if results_count was never recorded."""
    s = ev[(ev.event_type == "search") & ev.results_count.notna() & (ev.results_count == 0)]
    if since_days and not s.empty: s = s[s.ts > ev.ts.max() - pd.Timedelta(days=since_days)]
    s = s.dropna(subset=["query"]).assign(q=lambda x: x["query"].astype(str).str.lower().str.strip())
    s = s[s["q"] != ""]
    if s.empty:
        return pd.DataFrame(columns=["q", "searches", "last_seen", "location", "kind"])
    out = s.groupby("q").agg(searches=("q", "size"), last_seen=("ts", "max"), location=("location", lambda x: x.mode().iat[0] if x.notna().any() else None)).reset_index()
    out["kind"] = "observed"
    return out.sort_values("searches", ascending=False).head(top)

def opportunities(ev: pd.DataFrame, min_unfulfilled=3) -> list[dict]:
    """Demand with weak supply: repeated zero-result searches. Observed counts only."""
    u = unfulfilled_searches(ev)
    return [{"query": r.q, "zero_result_searches": int(r.searches), "location": r.location, "kind": "observed",
             "note": "People searched and found nothing. This is a listing opportunity, not a forecast."}
            for r in u.itertuples() if r.searches >= min_unfulfilled]

def weekday_pattern(ev: pd.DataFrame) -> dict:
    d = ev.assign(dow=ev.ts.dt.day_name()); c = d.groupby("dow").size()
    return {k: int(c.get(k, 0)) for k in ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]}

def daily_series(ev, category=None) -> pd.Series:
    e = ev if category is None else ev[ev.category == category]
    if e.empty:
        return pd.Series(dtype=float)
    e = e.assign(
        ts=pd.to_datetime(e["ts"], errors="coerce", utc=True).dt.tz_localize(None),
        w=e.event_type.map(WEIGHTS).fillna(0.0),
    ).dropna(subset=["ts"])
    if e.empty:
        return pd.Series(dtype=float)
    s = e.set_index("ts").w.resample("D").sum()
    return s.asfreq("D", fill_value=0.0)

def _weekday_profile_forecast(train: pd.Series, horizon: int) -> np.ndarray:
    recent = train.iloc[-28:]
    prof = recent.groupby(recent.index.dayofweek).mean()
    idx = pd.date_range(train.index[-1] + pd.Timedelta(days=1), periods=horizon)
    return np.array([prof.get(d.dayofweek, recent.mean()) for d in idx])

def backtest(series: pd.Series, horizon=7, folds=4) -> dict:
    """Chronological rolling-origin: seasonal-naive (same weekday last week) vs weekday-profile mean. MAE on score units."""
    errs = {"seasonal_naive": [], "weekday_profile": []}
    for k in range(folds, 0, -1):
        cut = len(series) - k * horizon
        if cut < 28: continue
        tr, te = series.iloc[:cut], series.iloc[cut:cut + horizon]
        if len(te) < horizon: continue
        errs["seasonal_naive"].append(np.mean(np.abs(np.resize(tr.iloc[-7:].values, len(te)) - te.values)))
        errs["weekday_profile"].append(np.mean(np.abs(_weekday_profile_forecast(tr, horizon) - te.values)))
    return {k: (float(np.mean(v)) if v else None) for k, v in errs.items()} | {"folds_used": len(errs["seasonal_naive"])}

def forecast(ev: pd.DataFrame, category=None, horizon=7) -> dict:
    horizon = max(1, int(horizon or 7))
    s = daily_series(ev, category)
    if len(s) < FORECAST_MIN_DAYS:
        return {"status": "not_available", "kind": "missing",
                "reason": f"Need >= {FORECAST_MIN_DAYS} days of history; have {len(s)}. No forecast is shown."}
    bt = backtest(s, horizon)
    if bt["folds_used"] < 2:
        return {"status": "not_available", "kind": "missing", "reason": "Not enough history for chronological validation."}
    use_prof = (
        bt["weekday_profile"] is not None
        and bt["seasonal_naive"] is not None
        and bt["weekday_profile"] <= bt["seasonal_naive"]
    )
    pred = _weekday_profile_forecast(s, horizon) if use_prof else np.resize(s.iloc[-7:].values, horizon)
    idx = pd.date_range(s.index[-1] + pd.Timedelta(days=1), periods=horizon)
    return {"status": "ok", "kind": "baseline_projection", "method": "weekday_profile" if use_prof else "seasonal_naive",
            "backtest_mae": bt, "forecast": {str(d.date()): round(float(v), 2) for d, v in zip(idx, pred)},
            "caveat": "Statistical projection of recorded activity from simple baselines; not a trained ML model and not guaranteed."}

def radar(ev_df: pd.DataFrame, window_days=14, now=None) -> dict:
    ev = load_events(ev_df)
    if ev.empty:
        return {"model_status": {"trained_model": False, "mode": "no_data"}, "message": "No usable events recorded yet."}
    cats = category_scores(ev, window_days, now)
    return {
        "model_status": {"trained_model": False, "mode": "rule_based_scores_from_observed_events",
                         "note": "No ML model is trained for demand; scores are transparent weighted counts."},
        "data_freshness": freshness(ev, now), "signals": availability(ev),
        "categories": cats.to_dict("records"),
        "trending_up": [r for r in cats.to_dict("records") if r["trend"] == "rising"],
        "falling": [r for r in cats.to_dict("records") if r["trend"] == "falling"],
        "unfulfilled_searches": unfulfilled_searches(ev).to_dict("records") if availability(ev)["has_results_count"] else
            {"kind": "missing", "reason": "results_count not recorded on search events."},
        "opportunities": opportunities(ev) if availability(ev)["has_results_count"] else [],
        "weekday_pattern": weekday_pattern(ev), "forecast": forecast(ev),
    }
