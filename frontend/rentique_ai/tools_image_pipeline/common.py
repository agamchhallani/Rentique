"""Shared helpers for the Rentique image pipeline.

SAFETY: nothing in this pipeline renames, moves, edits or deletes your original
images. Originals are only ever opened for reading. Every output file is
written inside the 'workspace' folder next to these scripts.
"""
import csv
import json
import os
import sys
from pathlib import Path

CATEGORIES = [
    "Furniture",
    "Home Appliances",
    "Event & Wedding Items",
    "Bikes, Scooters & Cycles",
    "Electronics",
    "Party Items",
    "Home & Garden Equipment",
    "Books & Study Material",
    "Travel Essentials",
    "Musical Instruments",
    "Beauty & Personal Styling",
    "Jewellery & Accessories",
    "Decoration & Aesthetic",
    "Occasion-based Clothing",
    "Kitchen & Household Equipment",
    "Sports & Fitness",
    "Medical Equipment",
    "Baby Products",
    "Pet Supplies",
    "Tools",
    "Others",
    "Needs Review",
]
NEEDS_REVIEW = "Needs Review"

SUPPORTED_EXTENSIONS = {".jpg", ".jpeg", ".jfif", ".png", ".webp", ".bmp", ".gif", ".tif", ".tiff"}

try:
    import pillow_heif  # type: ignore

    pillow_heif.register_heif_opener()
    SUPPORTED_EXTENSIONS.update({".heic", ".heif"})
except Exception:
    pass

MANIFEST_FIELDS = [
    "image_id", "original_filename", "relative_image_path",
    "image_width", "image_height", "file_format", "file_size_bytes", "sha256",
    "scan_status", "scan_error", "duplicate_group", "near_duplicate_group",
    "label_status", "confirmed_category",
]
LABEL_FIELDS = ["image_id", "original_filename", "relative_image_path",
                "confirmed_category", "labelled_at"]

def default_workspace() -> Path:
    return Path(__file__).resolve().parent / "workspace"

def add_common_args(ap):
    ap.add_argument("--workspace", default=str(default_workspace()),
                    help="Folder where all pipeline outputs are stored (default: .\\workspace)")

class Paths:
    def __init__(self, workspace):
        self.ws = Path(workspace).resolve()
        self.manifest = self.ws / "manifest.csv"
        self.labels = self.ws / "labels.csv"
        self.config = self.ws / "config.json"
        self.thumbs = self.ws / "thumbnails"
        self.sheets = self.ws / "contact_sheets"
        self.dataset = self.ws / "dataset"
        self.scan_report = self.ws / "scan_report.txt"

def read_csv(path):
    path = Path(path)
    if not path.exists():
        return []
    with open(path, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))

def write_csv(path, fieldnames, rows):
    """Write atomically (temp file, then replace) so a crash never corrupts a CSV."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    with open(tmp, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)
    os.replace(tmp, path)  # raises PermissionError if Excel has the file open

def save_config(paths, images_dir):
    paths.ws.mkdir(parents=True, exist_ok=True)
    with open(paths.config, "w", encoding="utf-8") as f:
        json.dump({"images_dir": str(images_dir)}, f, indent=2)

def load_images_dir(paths):
    if not paths.config.exists():
        sys.exit("ERROR: workspace\\config.json not found. Run 01_scan_images.py first.")
    try:
        with open(paths.config, encoding="utf-8") as f:
            data = json.load(f)
        raw_dir = data["images_dir"]
        if not isinstance(raw_dir, str) or not raw_dir.strip():
            raise KeyError("images_dir")
        d = Path(raw_dir)
    except (OSError, json.JSONDecodeError, KeyError, TypeError) as exc:
        sys.exit(f"ERROR: invalid workspace\\config.json ({exc}). Re-run 01_scan_images.py.")
    if not d.is_dir():
        sys.exit(f"ERROR: the image folder no longer exists: {d}\nRe-run 01_scan_images.py with the new path.")
    return d

def require_manifest(paths):
    rows = read_csv(paths.manifest)
    if not rows:
        sys.exit("ERROR: manifest.csv not found or empty. Run 01_scan_images.py first.")
    return rows

def load_labels(paths):
    """Returns {image_id: category}."""
    return {r["image_id"]: r["confirmed_category"] for r in read_csv(paths.labels)
            if r.get("confirmed_category")}

def sync_manifest_labels(paths):
    """Copy label info from labels.csv into manifest.csv (label_status, confirmed_category)."""
    rows = read_csv(paths.manifest)
    labels = load_labels(paths)
    for r in rows:
        cat = labels.get(r["image_id"], "")
        r["confirmed_category"] = cat
        r["label_status"] = "confirmed" if cat else "unlabelled"
    write_csv(paths.manifest, MANIFEST_FIELDS, rows)
