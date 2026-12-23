r"""Rerunnable, read-only dataset profiler for Rentique.
Usage (PowerShell):  python ai_data_prep\profile_datasets.py --data-dir "C:\path\to\csvs" --out-dir ai_data_prep\output
Never modifies the source files. Writes dataset_profile.json and prints a summary.
"""
import argparse, json, sys
from pathlib import Path
import pandas as pd

FILES = {
    "productsclassified.csv": {}, "productsfull.csv": {}, "productsfull2.csv": {},
    "ecommerce_dataset.csv": {}, "electronics_product.csv": {},
    "Furniture_Price_Prediction.csv": {},
    "dict.csv": {"header": None, "names": ["id", "label"]},  # file has NO header row
}

def profile(path, read_kwargs):
    df = pd.read_csv(path, low_memory=False, **read_kwargs)
    nulls = df.isna().sum()
    return {
        "rows": int(len(df)), "columns": {c: str(t) for c, t in df.dtypes.items()},
        "missing_values": {c: int(n) for c, n in nulls.items() if n},
        "exact_duplicate_rows": int(df.duplicated().sum()),
        "unique_per_column": {c: int(n) for c, n in df.nunique().items()},
    }, df

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data-dir", required=True); ap.add_argument("--out-dir", default="ai_data_prep/output")
    a = ap.parse_args()
    data_dir, out = Path(a.data_dir.strip('"')), Path(a.out_dir); out.mkdir(parents=True, exist_ok=True)
    report, frames = {}, {}
    for name, kw in FILES.items():
        p = data_dir / name
        if not p.exists():
            report[name] = {"status": "NOT FOUND"}; print(f"{name}: NOT FOUND"); continue
        report[name], frames[name] = profile(p, kw)
        r = report[name]; print(f"{name}: {r['rows']} rows, {r['exact_duplicate_rows']} duplicate rows, missing: {r['missing_values']}")
    if {"productsclassified.csv", "productsfull.csv", "productsfull2.csv"} <= frames.keys():
        pc, p1, p2 = (frames[k] for k in ("productsclassified.csv", "productsfull.csv", "productsfull2.csv"))
        report["_relationships"] = {
            "full2_urls_in_full": float(p2.url.isin(p1.url).mean()) if len(p2) else 0.0,
            "rows_only_in_full": int((~p1.url.isin(p2.url)).sum()),
            "rows_only_in_full_with_null_name": int((~p1.url.isin(p2.url) & p1.name.isna()).sum()),
            "classified_urls_in_full": float(pc.url.isin(p1.url).mean()) if len(pc) else 0.0,
            "classified_unique_itemids": int(pc.itemid.nunique()),
            "full_rows_with_empty_itemid_list": int((p1.itemid == "[]").sum()),
            "classes": int(pc.Classification.nunique()),
            "classes_under_5_rows": int((pc.Classification.value_counts() < 5).sum()),
        }
        print(report["_relationships"])
    (out / "dataset_profile.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Wrote {out / 'dataset_profile.json'}")

if __name__ == "__main__":
    sys.exit(main())
