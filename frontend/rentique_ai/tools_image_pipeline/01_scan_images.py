"""STEP 1 - Scan your image folder (READ-ONLY) and build workspace\\manifest.csv

What it does:
  * finds every supported image in the folder and all sub-folders
  * gives each image a stable ID
  * records width, height, format, size
  * detects corrupted / unreadable files
  * finds exact duplicates (identical bytes, via SHA-256)
  * flags near-duplicates (look almost the same, via a tiny image fingerprint)
Your original images are never modified.
"""
import argparse
import hashlib
import os
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

try:
    from PIL import Image, ImageOps
except ImportError:
    sys.exit("Pillow is not installed. Run:  python -m pip install -r requirements.txt")

import common

Image.MAX_IMAGE_PIXELS = None  # your own trusted photos; avoid false 'too large' errors

def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

def dhash(img):
    """64-bit 'difference hash': a tiny fingerprint of how an image looks."""
    g = img.convert("L").resize((9, 8), Image.LANCZOS).tobytes()
    bits = 0
    for r in range(8):
        for c in range(8):
            bits = (bits << 1) | (1 if g[r * 9 + c] > g[r * 9 + c + 1] else 0)
    return bits

def inspect_image(path):
    info = {"w": "", "h": "", "fmt": "", "err": "", "dhash": None}
    try:
        with Image.open(path) as im:
            info["fmt"] = im.format or ""
            im.verify()                       # quick structural check
        with Image.open(path) as im:
            im.load()                         # full decode catches truncated files
            info["w"], info["h"] = im.size
            if im.size[0] < 1 or im.size[1] < 1:
                raise ValueError("zero-size image")
            info["dhash"] = dhash(ImageOps.exif_transpose(im))
    except Exception as e:  # noqa: BLE001
        info["err"] = f"{type(e).__name__}: {e}"[:200]
        info["dhash"] = None
    return info

def is_inside(path, folder):
    try:
        Path(path).resolve().relative_to(folder)
        return True
    except ValueError:
        return False

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    common.add_common_args(ap)
    ap.add_argument("--images-dir", help="Full path to your image folder")
    ap.add_argument("--near-threshold", type=int, default=4,
                    help="Max fingerprint difference (0-64) to call two images near-duplicates (default 4)")
    ap.add_argument("--skip-near-duplicates", action="store_true")
    ap.add_argument("--max-near-compare", type=int, default=20000,
                    help="Skip near-duplicate search above this many unique images (it is slow)")
    args = ap.parse_args()

    paths = common.Paths(args.workspace)
    paths.ws.mkdir(parents=True, exist_ok=True)

    raw = args.images_dir or input("Enter the full path to your image folder: ")
    images_dir = Path(raw.strip().strip('"').strip("'")).expanduser()
    if not images_dir.is_dir():
        sys.exit(f"ERROR: folder not found: {images_dir}")
    images_dir = images_dir.resolve()
    if is_inside(paths.ws, images_dir):
        print("NOTE: the workspace is inside your image folder. It will be skipped while scanning, "
              "but keeping it elsewhere is tidier.")

    found, ignored = [], Counter()
    for root, dirs, files in os.walk(images_dir):
        dirs[:] = [d for d in dirs if not is_inside(Path(root) / d, paths.ws)]
        for name in files:
            ext = Path(name).suffix.lower()
            if ext in common.SUPPORTED_EXTENSIONS:
                found.append(Path(root) / name)
            else:
                ignored[ext or "(no extension)"] += 1
    found.sort(key=lambda p: str(p).lower())
    print(f"Found {len(found)} supported image files. Inspecting (read-only)...")

    old_labels = common.load_labels(paths)

    rows, used_ids, t0 = [], set(), time.time()
    for n, p in enumerate(found, 1):
        rel = p.relative_to(images_dir).as_posix()
        iid = "IMG_" + hashlib.sha1(rel.lower().encode("utf-8")).hexdigest()[:10]
        while iid in used_ids:                     # essentially never happens
            iid = "IMG_" + hashlib.sha1((iid + rel).encode()).hexdigest()[:10]
        used_ids.add(iid)
        try:
            size = p.stat().st_size
            digest = sha256_file(p)
            info = inspect_image(p)
        except OSError as e:
            size, digest = 0, ""
            info = {"w": "", "h": "", "fmt": "", "err": f"OSError: {e}"[:200], "dhash": None}
        rows.append({
            "image_id": iid, "original_filename": p.name, "relative_image_path": rel,
            "image_width": info["w"], "image_height": info["h"], "file_format": info["fmt"],
            "file_size_bytes": size, "sha256": digest,
            "scan_status": "corrupted" if info["err"] else "ok",
            "scan_error": info["err"], "duplicate_group": "", "near_duplicate_group": "",
            "label_status": "unlabelled", "confirmed_category": "", "_dhash": info["dhash"],
        })
        if n % 100 == 0 or n == len(found):
            print(f"  {n}/{len(found)}  ({time.time() - t0:.0f}s)", end="\r")
    print()

    by_hash = defaultdict(list)
    for r in rows:
        if r["scan_status"] == "ok":
            by_hash[r["sha256"]].append(r)
    dup_groups = [g for g in by_hash.values() if len(g) > 1]
    dup_groups.sort(key=lambda g: g[0]["relative_image_path"].lower())
    for i, g in enumerate(dup_groups, 1):
        for r in g:
            r["duplicate_group"] = f"DUP_{i:04d}"

    near_count = 0
    if not args.skip_near_duplicates:
        reps = [g[0] for g in by_hash.values() if g[0]["_dhash"] is not None]
        if len(reps) > args.max_near_compare:
            print(f"Skipping near-duplicate search ({len(reps)} unique images > {args.max_near_compare}). "
                  "Use --max-near-compare to raise the limit.")
        else:
            print(f"Searching for near-duplicates among {len(reps)} unique images...")
            parent = list(range(len(reps)))

            def find(x):
                while parent[x] != x:
                    parent[x] = parent[parent[x]]
                    x = parent[x]
                return x

            hashes = [r["_dhash"] for r in reps]
            for i in range(len(reps)):
                hi = hashes[i]
                for j in range(i + 1, len(reps)):
                    if (hi ^ hashes[j]).bit_count() <= args.near_threshold:
                        parent[find(i)] = find(j)
            comps = defaultdict(list)
            for i in range(len(reps)):
                comps[find(i)].append(reps[i])
            near_groups = [c for c in comps.values() if len(c) > 1]
            near_groups.sort(key=lambda c: min(r["relative_image_path"].lower() for r in c))
            for k, comp in enumerate(near_groups, 1):
                for rep in comp:
                    for member in by_hash[rep["sha256"]]:
                        member["near_duplicate_group"] = f"NEAR_{k:04d}"
            near_count = len(near_groups)

    for r in rows:
        cat = old_labels.get(r["image_id"], "")
        if cat:
            r["confirmed_category"], r["label_status"] = cat, "confirmed"
    common.write_csv(paths.manifest, common.MANIFEST_FIELDS, rows)
    common.save_config(paths, images_dir)

    ok = [r for r in rows if r["scan_status"] == "ok"]
    bad = [r for r in rows if r["scan_status"] != "ok"]
    fmts = Counter(r["file_format"] for r in ok)
    extra_copies = sum(len(g) - 1 for g in dup_groups)
    small = sum(1 for r in ok if min(int(r["image_width"]), int(r["image_height"])) < 224)
    lines = [
        "RENTIQUE IMAGE SCAN REPORT", "=" * 40,
        f"Image folder:               {images_dir}",
        f"Supported image files:      {len(rows)}",
        f"  readable:                 {len(ok)}",
        f"  corrupted / unreadable:   {len(bad)}",
        f"Formats (readable files):   {dict(fmts)}",
        f"Exact-duplicate groups:     {len(dup_groups)}  ({extra_copies} extra copies)",
        f"Near-duplicate groups:      {near_count}  (look-alikes - review them)",
        f"Images with short side <224px (low resolution): {small}",
        f"Unique images after removing exact copies: {len(by_hash)}",
        f"Non-image files ignored:    {dict(ignored) if ignored else 'none'}",
    ]
    if bad:
        lines += ["", "Corrupted / unreadable files:"] + [f"  {r['relative_image_path']}  ->  {r['scan_error']}" for r in bad]
    report = "\n".join(lines)
    paths.scan_report.write_text(report, encoding="utf-8")
    print("\n" + report)
    print(f"\nManifest written to: {paths.manifest}")
    print("Your original images were not touched.")

if __name__ == "__main__":
    main()
