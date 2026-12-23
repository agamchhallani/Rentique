"""STEP 4 - Check your labels and make train / validation / test lists.

Run this ONLY after you have labelled your images. It does NOT train any model.
It will:
  * validate every label against the Rentique category list
  * leave out corrupted files, unlabelled images and 'Needs Review' images
  * keep only one copy of each exact-duplicate image (use --keep-exact-duplicates to keep all)
  * keep duplicates and look-alikes together in the SAME split (prevents data leakage)
  * split each category separately (stratified by category), by group
  * report how many images each category has and which have too few
Output goes to workspace\\dataset\\ as CSV lists. No images are copied, moved or changed.
"""
import argparse
import random
import sys
from collections import Counter, defaultdict

import common

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    common.add_common_args(ap)
    ap.add_argument("--train", type=float, default=0.70)
    ap.add_argument("--val", type=float, default=0.15)
    ap.add_argument("--test", type=float, default=0.15)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--min-per-category", type=int, default=30,
                    help="Categories with fewer usable images are flagged TOO_FEW (default 30)")
    ap.add_argument("--keep-exact-duplicates", action="store_true")
    args = ap.parse_args()

    if min(args.train, args.val, args.test) < 0 or abs(args.train + args.val + args.test - 1.0) > 1e-6:
        sys.exit("ERROR: --train, --val and --test must be >= 0 and add up to 1.0")

    paths = common.Paths(args.workspace)
    images_dir = common.load_images_dir(paths)
    manifest = common.require_manifest(paths)
    label_rows = common.read_csv(paths.labels)
    if not label_rows:
        sys.exit("ERROR: labels.csv is empty. Label some images with 03_label_app.py first.")

    by_id = {r["image_id"]: r for r in manifest}
    problems, labels = [], {}
    for r in label_rows:
        iid, cat = r["image_id"], (r.get("confirmed_category") or "").strip()
        if iid not in by_id:
            problems.append(f"label for unknown image_id {iid} (ignored)")
        elif cat not in common.CATEGORIES:
            problems.append(f"{iid}: invalid category '{cat}' (excluded)")
        else:
            labels[iid] = cat

    excluded, eligible = [], []
    seen_dup = set()
    for r in manifest:
        iid = r["image_id"]
        cat = labels.get(iid)
        if r["scan_status"] != "ok":
            excluded.append((iid, r["relative_image_path"], "corrupted/unreadable"))
        elif cat is None:
            excluded.append((iid, r["relative_image_path"], "unlabelled or invalid label"))
        elif cat == common.NEEDS_REVIEW:
            excluded.append((iid, r["relative_image_path"], "marked Needs Review"))
        elif r["duplicate_group"] and not args.keep_exact_duplicates:
            if r["duplicate_group"] in seen_dup:
                excluded.append((iid, r["relative_image_path"], "exact duplicate of another image"))
                continue
            seen_dup.add(r["duplicate_group"])
            eligible.append(r)
        else:
            eligible.append(r)

    def gkey(r):
        return r["near_duplicate_group"] or r["duplicate_group"] or r["image_id"]

    groups = defaultdict(list)
    for r in eligible:
        groups[gkey(r)].append(r)
    conflicts = [k for k, g in groups.items() if len({labels[x["image_id"]] for x in g}) > 1]

    ratios = {"train": args.train, "val": args.val, "test": args.test}
    active_splits = tuple(s for s in ("train", "val", "test") if ratios[s] > 0)
    assign = {}
    by_cat_groups = defaultdict(list)
    for k, g in sorted(groups.items()):
        by_cat_groups[labels[sorted(x["image_id"] for x in g)[0]]].append(k)
    rng = random.Random(args.seed)
    for cat, keys in by_cat_groups.items():
        rng.shuffle(keys)
        total = sum(len(groups[k]) for k in keys)
        target = {s: total * ratios[s] for s in active_splits}
        have = {s: 0 for s in active_splits}
        for k in keys:
            s = max(active_splits, key=lambda x: target[x] - have[x])
            assign[k] = s
            have[s] += len(groups[k])

    splits = {"train": [], "val": [], "test": []}
    for k, g in groups.items():
        for r in g:
            splits[assign[k]].append({
                "image_id": r["image_id"], "image_path": str(images_dir / r["relative_image_path"]),
                "relative_image_path": r["relative_image_path"],
                "category": labels[r["image_id"]], "group_id": k})
    fields = ["image_id", "image_path", "relative_image_path", "category", "group_id"]
    paths.dataset.mkdir(parents=True, exist_ok=True)
    for s, rows in splits.items():
        common.write_csv(paths.dataset / f"{s}.csv", fields, sorted(rows, key=lambda x: x["image_id"]))
    common.write_csv(paths.dataset / "excluded.csv", ["image_id", "relative_image_path", "reason"],
                     [dict(zip(("image_id", "relative_image_path", "reason"), e)) for e in excluded])

    cnt = {s: Counter(r["category"] for r in rows) for s, rows in splits.items()}
    grp_count = Counter()
    for k, g in groups.items():
        grp_count[labels[sorted(x["image_id"] for x in g)[0]]] += 1
    dist, warn = [], []
    for cat in common.CATEGORIES:
        if cat == common.NEEDS_REVIEW:
            continue
        n = sum(cnt[s][cat] for s in cnt)
        status = "OK"
        if n == 0:
            status = "NO_EXAMPLES"
        elif n < args.min_per_category:
            status = "TOO_FEW"
        elif grp_count[cat] < 3 or not (cnt["val"][cat] and cnt["test"][cat]):
            status = "TOO_FEW_GROUPS"
        if status != "OK":
            warn.append(f"{cat}: {n} usable images, {grp_count[cat]} independent groups -> {status}")
        dist.append({"category": cat, "usable_images": n, "independent_groups": grp_count[cat],
                     "train": cnt["train"][cat], "val": cnt["val"][cat], "test": cnt["test"][cat],
                     "status": status})
    common.write_csv(paths.dataset / "class_distribution.csv",
                     ["category", "usable_images", "independent_groups", "train", "val", "test", "status"], dist)

    reasons = Counter(e[2] for e in excluded)
    n_rev = sum(1 for e in excluded if e[2] == "marked Needs Review")
    unlabelled = sum(1 for e in excluded if e[2].startswith("unlabelled"))
    lines = ["RENTIQUE DATASET REPORT", "=" * 40,
             f"Images in manifest:            {len(manifest)}",
             f"Suitable for training:         {len(eligible)}",
             f"  train / val / test:          {len(splits['train'])} / {len(splits['val'])} / {len(splits['test'])}",
             f"Still need labelling:          {unlabelled}",
             f"Marked Needs Review:           {n_rev}",
             f"Excluded (all reasons):        {dict(reasons)}", "",
             f"{'Category':34}{'usable':>7}{'groups':>7}{'train':>7}{'val':>6}{'test':>6}  status"]
    lines += [f"{d['category']:34}{d['usable_images']:>7}{d['independent_groups']:>7}{d['train']:>7}"
              f"{d['val']:>6}{d['test']:>6}  {d['status']}" for d in dist]
    if warn:
        lines += ["", f"CATEGORIES NEEDING MORE EXAMPLES (minimum {args.min_per_category}):"] + [f"  - {w}" for w in warn]
    if conflicts:
        lines += ["", "LOOK-ALIKE GROUPS WITH MIXED LABELS (please double-check these):"] + [f"  - {c}" for c in conflicts]
    if problems:
        lines += ["", "LABEL PROBLEMS:"] + [f"  - {p}" for p in problems]
    lines += ["", f"Split seed: {args.seed}.  No model was trained. Review label quality before training."]
    report = "\n".join(lines)
    (paths.dataset / "split_report.txt").write_text(report, encoding="utf-8")
    print(report)
    print(f"\nFiles written to: {paths.dataset}")

if __name__ == "__main__":
    main()
