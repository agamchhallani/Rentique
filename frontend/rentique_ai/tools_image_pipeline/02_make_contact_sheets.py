"""STEP 2 - Make thumbnails and contact sheets so you can SEE your products.

Creates (inside workspace\\):
  thumbnails\\<image_id>.jpg     small copies used by the labelling tool
  contact_sheets\\sheet_001.jpg  pages of thumbnails with their IDs underneath
  contact_sheets\\index.html     open this in your browser to flip through the sheets
Originals are only read, never changed. Exact-duplicate images appear once (with "xN").
"""
import argparse
import html
import sys

try:
    from PIL import Image, ImageDraw, ImageFont, ImageOps
except ImportError:
    sys.exit("Pillow is not installed. Run:  python -m pip install -r requirements.txt")

import common

Image.MAX_IMAGE_PIXELS = None
THUMB = 256

def load_font(size):
    for name in ("arial.ttf", "segoeui.ttf", "DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()

def make_thumb(src, dst):
    with Image.open(src) as im:
        try:
            im.draft("RGB", (THUMB * 2, THUMB * 2))   # fast decode for big JPEGs
        except Exception:  # noqa: BLE001
            pass
        im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
            im = im.convert("RGBA")
            bg = Image.new("RGB", im.size, "white")
            bg.paste(im, mask=im.split()[-1])
            im = bg
        else:
            im = im.convert("RGB")
        im.thumbnail((THUMB, THUMB))
        im.save(dst, "JPEG", quality=85)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    common.add_common_args(ap)
    ap.add_argument("--cols", type=int, default=6)
    ap.add_argument("--rows", type=int, default=5)
    args = ap.parse_args()
    if args.cols < 1 or args.rows < 1:
        sys.exit("ERROR: --cols and --rows must be >= 1")

    paths = common.Paths(args.workspace)
    images_dir = common.load_images_dir(paths)
    manifest = common.require_manifest(paths)
    labels = common.load_labels(paths)
    paths.thumbs.mkdir(parents=True, exist_ok=True)
    paths.sheets.mkdir(parents=True, exist_ok=True)

    seen, reps, group_size = set(), [], {}
    for r in manifest:
        if r["scan_status"] != "ok":
            continue
        g = r["duplicate_group"]
        if g:
            group_size[g] = group_size.get(g, 0) + 1
            if g in seen:
                continue
            seen.add(g)
        reps.append(r)

    print(f"Creating thumbnails for {len(reps)} images...")
    failed = 0
    for n, r in enumerate(reps, 1):
        dst = paths.thumbs / f"{r['image_id']}.jpg"
        if not dst.exists():
            try:
                make_thumb(images_dir / r["relative_image_path"], dst)
            except Exception as e:  # noqa: BLE001
                failed += 1
                print(f"  could not thumbnail {r['relative_image_path']}: {e}")
        if n % 100 == 0 or n == len(reps):
            print(f"  {n}/{len(reps)}", end="\r")
    print()

    cell_w, cell_h = 220, 290
    per_sheet = args.cols * args.rows
    font, small = load_font(15), load_font(13)
    sheet_files = []
    for s in range(0, len(reps), per_sheet):
        chunk = reps[s:s + per_sheet]
        W, H = args.cols * cell_w, args.rows * cell_h + 30
        sheet = Image.new("RGB", (W, H), "white")
        d = ImageDraw.Draw(sheet)
        d.text((8, 6), f"Rentique contact sheet {s // per_sheet + 1} - images {s + 1} to {s + len(chunk)}",
               fill="black", font=font)
        for i, r in enumerate(chunk):
            x, y = (i % args.cols) * cell_w, (i // args.cols) * cell_h + 30
            d.rectangle([x + 4, y + 4, x + cell_w - 4, y + cell_h - 4], outline=(200, 200, 200))
            tp = paths.thumbs / f"{r['image_id']}.jpg"
            if tp.exists():
                with Image.open(tp) as t:
                    t.thumbnail((cell_w - 20, 200))
                    sheet.paste(t, (x + (cell_w - t.width) // 2, y + 10 + (200 - t.height) // 2))
            d.text((x + 10, y + 215), r["image_id"], fill="black", font=font)
            extra = []
            g = r["duplicate_group"]
            if g:
                extra.append(f"x{group_size[g]} copies")
            if r["near_duplicate_group"]:
                extra.append("look-alikes")
            if extra:
                d.text((x + 10, y + 235), ", ".join(extra), fill=(160, 90, 0), font=small)
            lab = labels.get(r["image_id"], "")
            d.text((x + 10, y + 255), (lab[:26] if lab else "(unlabelled)"),
                   fill=(0, 110, 0) if lab else (150, 150, 150), font=small)
        name = f"sheet_{s // per_sheet + 1:03d}.jpg"
        sheet.save(paths.sheets / name, "JPEG", quality=88)
        sheet_files.append(name)

    body = "".join(f'<h3>{html.escape(n)}</h3><img src="{html.escape(n)}" style="max-width:100%;border:1px solid #ccc">'
                   for n in sheet_files)
    (paths.sheets / "index.html").write_text(
        f"<!doctype html><meta charset='utf-8'><title>Rentique contact sheets</title>"
        f"<body style='font-family:Segoe UI,Arial;margin:20px'><h2>Rentique contact sheets</h2>"
        f"<p>{len(reps)} images on {len(sheet_files)} sheets. Use the ID under each picture "
        f"to refer to it.</p>{body}</body>", encoding="utf-8")

    print(f"Thumbnails:     {paths.thumbs}")
    print(f"Contact sheets: {paths.sheets}  ({len(sheet_files)} sheets)")
    print(f"Open in browser: {paths.sheets / 'index.html'}")
    if failed:
        print(f"WARNING: {failed} thumbnails failed (see messages above).")

if __name__ == "__main__":
    main()
