# Rentique AI (standalone source code)

A self-contained Python package + small HTTP service. **Nothing here touches your Rentique app**; you integrate it
by calling the HTTP endpoints from your backend (see `integration_guide.md`).

| Feature | Status | Evidence |
|---|---|---|
| Text category classifier | Working **prototype**; source labels are LL Bean classes, not Rentique categories | grouped CV: acc 0.694, macro-F1 0.575 on 28 classes (see model_evaluation.md) |
| Image category classifier | Code complete, **not run or tested** (no torch here, no images) | needs your labelled images |
| Demand Radar | Working, rule-based from events you record; no trained model | unit-tested on synthetic events only |
| Recommender | Working, content-based, availability/budget-aware | unit-tested on a tiny synthetic catalogue |
| Price estimation | Experimental **retail** estimators (furniture EGP?, electronics INR) | grouped CV beats median baseline |
| HTTP service | Working | 19 unit/API tests pass + live curl smoke test |

## Layout
```
rentique_ai/        package (text_classifier, image_classifier, demand, recommender, price, service)
scripts/            train_text.py train_image.py train_price.py run_service.py profile_datasets.py
tools_image_pipeline/  YOUR existing Windows image scan/label/split scripts (unchanged)
tests/test_all.py   python -m unittest discover -s tests
config/category_map.json   YOU map source labels -> Rentique categories (empty by default)
docs/  reports/  models/ (generated, git-ignored)  data/ (git-ignored)
```

## Windows PowerShell quick start
```powershell
cd C:\Rentique_AI                                   # wherever you unzip this
py -m venv .venv ; .\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip ; python -m pip install -r requirements.txt
# set RENTIQUE_AI_API_KEY in .env (never commit .env)
# put your CSVs in .\data\
python scripts\train_text.py --csv data\productsclassified.csv --title name --desc fulldescription --label Classification --group itemid
python scripts\train_price.py --kind furniture --csv data\Furniture_Price_Prediction.csv
python scripts\train_price.py --kind electronics --csv data\electronics_product.csv
python -m unittest discover -s tests -v
python scripts\run_service.py                       # http://127.0.0.1:8001/health
```
Image preparation & training steps are in `docs\image_preparation.md` (`01_scan_images.py` -> `02_make_contact_sheets.py` -> `03_label_app.py` -> `04_validate_and_split.py`; pass `"C:\Images"` without trailing backslash). Do not commit `data/`, `models/`, `.env`, or images.
