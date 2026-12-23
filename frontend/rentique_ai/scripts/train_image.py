r"""Train the image classifier from the CSVs written by your 04_validate_and_split.py
(workspace\dataset\train.csv / val.csv / test.csv with columns image_path, category).

  python scripts\train_image.py --dataset-dir C:\Rentique_dataset_prep\workspace\dataset

Only categories with >= --min-train images in train are used; others are listed and skipped.
The test split is touched ONCE, at the end. Writes models\image_classifier.pt and reports\image_eval.json
"""
import argparse, csv, json, sys, time
from collections import Counter
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from rentique_ai import image_classifier as ic, config

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dataset-dir", required=True); ap.add_argument("--epochs-head", type=int, default=5)
    ap.add_argument("--epochs-finetune", type=int, default=5); ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--min-train", type=int, default=20); ap.add_argument("--workers", type=int, default=0)
    a = ap.parse_args()
    torch, tv = ic._torch()
    from PIL import Image, ImageOps
    from sklearn.metrics import accuracy_score, f1_score, classification_report, confusion_matrix

    def read(n):
        with open(Path(a.dataset_dir) / f"{n}.csv", newline="", encoding="utf-8") as f: return list(csv.DictReader(f))
    tr, va, te = read("train"), read("val"), read("test")
    cnt = Counter(r["category"] for r in tr)
    classes = sorted(c for c, n in cnt.items() if n >= a.min_train)
    skipped = {c: n for c, n in cnt.items() if n < a.min_train}
    if len(classes) < 2: sys.exit(f"Need >=2 categories with >= {a.min_train} train images. Counts: {dict(cnt)}")
    cid = {c: i for i, c in enumerate(classes)}
    keep = lambda rows: [r for r in rows if r["category"] in cid]
    tr, va, te = keep(tr), keep(va), keep(te)
    if not va or not te:
        sys.exit(f"Need non-empty val and test splits (got train={len(tr)}, val={len(va)}, test={len(te)})")
    print("classes:", classes, "| skipped (too few):", skipped, "| sizes", len(tr), len(va), len(te))

    class DS(torch.utils.data.Dataset):
        def __init__(s, rows, train): s.rows, s.tf = rows, ic.transforms(train)
        def __len__(s): return len(s.rows)
        def __getitem__(s, i):
            r = s.rows[i]
            with Image.open(r["image_path"]) as im:
                rgb = ImageOps.exif_transpose(im).convert("RGB")
            return s.tf(rgb), cid[r["category"]]
    dl = lambda rows, train: torch.utils.data.DataLoader(DS(rows, train), batch_size=a.batch, shuffle=train, num_workers=a.workers)
    dtr, dva, dte = dl(tr, True), dl(va, False), dl(te, False)
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    model = ic.build_model(len(classes), pretrained=True).to(dev)
    w = torch.tensor([len(tr) / (len(classes) * cnt[c]) for c in classes], dtype=torch.float, device=dev)
    lossf = torch.nn.CrossEntropyLoss(weight=w)

    def run_epoch(loader, opt=None):
        model.train(opt is not None); tot = 0.0
        with torch.set_grad_enabled(opt is not None):
            for x, y in loader:
                x, y = x.to(dev), y.to(dev); out = model(x); l = lossf(out, y)
                if opt: opt.zero_grad(); l.backward(); opt.step()
                tot += l.item() * len(y)
        return tot / max(len(loader.dataset), 1)

    def predict(loader):
        model.eval(); P, Y = [], []
        with torch.no_grad():
            for x, y in loader: P += model(x.to(dev)).argmax(1).cpu().tolist(); Y += y.tolist()
        return Y, P

    def stage(params, lr, epochs, tag, best, best_state):
        opt = torch.optim.AdamW(params, lr=lr)
        for e in range(epochs):
            t = run_epoch(dtr, opt); v = run_epoch(dva)
            print(f"[{tag}] epoch {e+1}/{epochs} train_loss={t:.4f} val_loss={v:.4f}")
            if v < best:
                best = v
                best_state = {k: x.detach().cpu().clone() for k, x in model.state_dict().items()}
        return best, best_state

    best, best_state = float("inf"), None
    for p in model.features.parameters(): p.requires_grad = False
    best, best_state = stage(model.classifier.parameters(), 1e-3, a.epochs_head, "head", best, best_state)
    for p in model.features.parameters(): p.requires_grad = True
    best, best_state = stage(model.parameters(), 1e-4, a.epochs_finetune, "finetune", best, best_state)
    if best_state is None:
        best_state = {k: x.detach().cpu().clone() for k, x in model.state_dict().items()}
    model.load_state_dict(best_state)

    Y, P = predict(dte)   # test set used once
    labels = list(range(len(classes)))
    rep = {"classes": classes, "skipped_classes_too_few_train_images": skipped,
           "n_train": len(tr), "n_val": len(va), "n_test": len(te),
           "test_accuracy": accuracy_score(Y, P), "test_macro_f1": f1_score(Y, P, average="macro", labels=labels, zero_division=0),
           "per_class": classification_report(Y, P, labels=labels, target_names=classes, output_dict=True, zero_division=0),
           "confusion_matrix": confusion_matrix(Y, P, labels=labels).tolist(), "device": dev,
           "caveat": "Scores are uncalibrated softmax outputs. Small test classes give unstable per-class numbers."}
    config.models_dir().mkdir(parents=True, exist_ok=True); (config.ROOT / "reports").mkdir(parents=True, exist_ok=True)
    torch.save({"classes": classes, "state_dict": best_state,
                "meta": {"backbone": "mobilenet_v3_large", "n_train": len(tr), "test_macro_f1": rep["test_macro_f1"],
                         "trained_at": time.strftime("%Y-%m-%d %H:%M:%S")}}, config.models_dir() / ic.MODEL_FILE)
    (config.ROOT / "reports" / "image_eval.json").write_text(json.dumps(rep, indent=2), encoding="utf-8")
    print(f"test accuracy={rep['test_accuracy']:.3f} macro-F1={rep['test_macro_f1']:.3f}  -> reports\\image_eval.json")

if __name__ == "__main__":
    main()
