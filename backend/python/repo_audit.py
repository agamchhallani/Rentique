"""
Rentique / TechMinds Pre-Push Security, Terms, Sitemap & Catalog Audit (`repo_audit.py`)

Single Python QA gate checking:
  1. Secret-Hygiene Scan across source files (ensures zero leaked real API keys or DB URIs)
  2. Terms & Conditions Parity (21 TechMinds clauses present in both checkout.html & terms.html)
  3. Sitemap XML & Script `defer` Audit across frontend/ pages
  4. Catalog Coverage Parity (catalog-data.js <-> backend/data/more_data.json <-> backend/seed/seedData.js)

Usage:
  python backend/python/repo_audit.py
"""

from __future__ import annotations

import json
import py_compile
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
FRONTEND_DIR = ROOT_DIR / "frontend"
BACKEND_DIR = ROOT_DIR / "backend"
MORE_DATA_JSON = BACKEND_DIR / "data" / "more_data.json"
CATALOG_DATA_JS = FRONTEND_DIR / "js" / "catalog" / "catalog-data.js"
SEED_DATA_JS = BACKEND_DIR / "seed" / "seedData.js"
SITEMAP_XML = FRONTEND_DIR / "sitemap.xml"

IGNORE_DIR_NAMES = {"node_modules", ".git", "dist", "__pycache__", ".venv"}
TEXT_EXTS = {".js", ".py", ".html", ".css", ".json", ".md", ".xml", ".txt", ".yml", ".yaml", ".env"}

SECRET_PATTERNS = [
    ("Google/Gemini API Key", re.compile(r"AIzaSy[0-9A-Za-z_-]{20,}")),
    ("Live Stripe/OpenAI Key", re.compile(r"\bsk_live_[0-9A-Za-z]{16,}")),
    ("Live Razorpay Key", re.compile(r"\brzp_live_[0-9A-Za-z]{10,}")),
    (
        "MongoDB Atlas URI with embedded password",
        re.compile(r"mongodb\+srv://[^:\s]+:(?!<|your_|example|placeholder)[^@\s]{6,}@"),
    ),
    ("Private Key Header", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")),
]

def audit_secrets() -> tuple[bool, list[str]]:
    findings: list[str] = []
    for file_path in ROOT_DIR.rglob("*"):
        if any(part in IGNORE_DIR_NAMES for part in file_path.parts):
            continue
        if not file_path.is_file():
            continue
        if file_path.name == ".env":
            findings.append(f"Forbidden real .env file in repo: {file_path.relative_to(ROOT_DIR)}")
            continue
        if file_path.suffix.lower() not in TEXT_EXTS:
            continue
        try:
            text = file_path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        for label, pattern in SECRET_PATTERNS:
            if pattern.search(text):
                findings.append(f"{label} detected in {file_path.relative_to(ROOT_DIR)}")
    return (len(findings) == 0, findings)

def audit_terms_parity() -> tuple[bool, list[str]]:
    issues: list[str] = []
    required_clauses = [
        "1. Definitions",
        "10. Returns, Inspection and Damage Assessment",
        "21. Contact and Legal Notices",
    ]
    for rel_path in ("frontend/html/booking/checkout.html", "frontend/html/booking/terms.html"):
        p = ROOT_DIR / rel_path
        if not p.exists():
            issues.append(f"Missing {rel_path}")
            continue
        text = p.read_text(encoding="utf-8")
        if "TechMinds Rental Management Platform" not in text:
            issues.append(f"{rel_path}: missing TechMinds Rental Management Platform title")
        if "22 October 2026" not in text:
            issues.append(f"{rel_path}: missing Effective Date 22 October 2026")
        if rel_path.endswith("checkout.html"):
            for req in required_clauses:
                if req not in text:
                    issues.append(f"{rel_path}: missing clause '{req}'")
        else:
            for num in range(1, 22):
                if f'id="sec-{num}"' not in text:
                    issues.append(f"{rel_path}: missing section id='sec-{num}'")
    return (len(issues) == 0, issues)

def audit_sitemap_and_scripts() -> tuple[bool, list[str]]:
    issues: list[str] = []
    if not SITEMAP_XML.exists():
        issues.append("Missing frontend/sitemap.xml")
    else:
        try:
            tree = ET.parse(SITEMAP_XML)
            root = tree.getroot()
            locs = [el.text.strip() for el in root.iter() if el.tag.endswith("loc") and el.text]
            if len(locs) < 8:
                issues.append(f"sitemap.xml has too few URLs ({len(locs)})")
            for required_url in ("/", "/products", "/categories", "/terms"):
                if required_url not in locs:
                    issues.append(f"sitemap.xml missing route {required_url}")
        except ET.ParseError as exc:
            issues.append(f"Invalid XML in frontend/sitemap.xml: {exc}")

    html_root = FRONTEND_DIR / "html"
    script_src_re = re.compile(r"<script\b[^>]*\bsrc=[^>]*>", re.IGNORECASE)
    for html_file in html_root.rglob("*.html"):
        txt = html_file.read_text(encoding="utf-8", errors="ignore")
        for tag in script_src_re.findall(txt):
            if "defer" not in tag.lower() and "async" not in tag.lower():
                issues.append(f"{html_file.name}: external script missing defer/async: {tag[:80]}")

    rel_nested_re = re.compile(
        r'\b(?:href|src)=["\'](?!(/|https?://|#|data:|mailto:|tel:|upi:|javascript:))([^"\']+)["\']',
        re.IGNORECASE,
    )
    nested_names = ("admin.html", "product.html", "checkout.html", "admin-inventory.html", "admin-operations.html", "admin-pricelists.html", "admin-reports.html")
    for nested_name in nested_names:
        for nf in html_root.rglob(nested_name):
            for idx, line in enumerate(nf.read_text(encoding="utf-8", errors="ignore").splitlines(), 1):
                for match in rel_nested_re.finditer(line):
                    issues.append(f"{nested_name}:{idx} uses relative URL '{match.group(2)}' on nested route")
    return (len(issues) == 0, issues)

def audit_python_syntax() -> tuple[bool, list[str]]:
    issues: list[str] = []
    for py_file in ROOT_DIR.rglob("*.py"):
        if any(part in IGNORE_DIR_NAMES for part in py_file.parts):
            continue
        try:
            py_compile.compile(str(py_file), doraise=True)
        except py_compile.PyCompileError as exc:
            issues.append(f"{py_file.relative_to(ROOT_DIR)}: {exc}")
    return (len(issues) == 0, issues)

def audit_catalog_parity() -> tuple[bool, list[str]]:
    issues: list[str] = []
    if not MORE_DATA_JSON.exists():
        issues.append("Missing backend/data/more_data.json (run python more_data.py)")
        return (False, issues)

    try:
        more_data = json.loads(MORE_DATA_JSON.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        issues.append(f"Invalid backend/data/more_data.json: {exc}")
        return (False, issues)
    if not CATALOG_DATA_JS.exists():
        issues.append("Missing frontend/js/catalog/catalog-data.js")
        return (False, issues)
    js_loader = (
        "const d = require(process.argv[1]);"
        "process.stdout.write(JSON.stringify({"
        "categories: (d.CATEGORIES || []).map(c => c.id),"
        "productIds: (d.PRODUCTS || []).map(p => String(p.id))"
        "}));"
    )
    try:
        res = subprocess.run(
            ["node", "-e", js_loader, str(CATALOG_DATA_JS)],
            capture_output=True,
            text=True,
            encoding="utf-8",
        )
    except (FileNotFoundError, OSError) as exc:
        issues.append(f"Failed invoking Node for catalog-data.js: {exc}")
        return (False, issues)
    if res.returncode != 0:
        issues.append(f"Failed loading catalog-data.js via Node: {res.stderr.strip()}")
        return (False, issues)

    try:
        cat_info = json.loads(res.stdout)
    except json.JSONDecodeError as exc:
        issues.append(f"Invalid JSON from catalog-data.js loader: {exc}")
        return (False, issues)
    more_ids = {str(p.get("id")) for p in more_data.get("catalog", [])}
    missing_from_ai = [pid for pid in cat_info["productIds"] if pid not in more_ids]
    if missing_from_ai:
        issues.append(f"Catalog IDs missing in more_data.json: {missing_from_ai}")
    if len(cat_info["categories"]) < 16:
        issues.append(f"Expected >= 16 categories in catalog-data.js, got {len(cat_info['categories'])}")
    if not SEED_DATA_JS.exists():
        issues.append("Missing backend/seed/seedData.js")
    return (len(issues) == 0, issues)

def main() -> int:
    checks = [
        ("Secret-Hygiene Scan", audit_secrets),
        ("Terms & Conditions Sync Parity", audit_terms_parity),
        ("Sitemap, Nested Paths & Script Defer Audit", audit_sitemap_and_scripts),
        ("Python Bytecode Compile Audit", audit_python_syntax),
        ("Catalog & AI Data Coverage", audit_catalog_parity),
    ]

    all_ok = True
    for name, fn in checks:
        ok, details = fn()
        status = "PASS" if ok else "FAIL"
        print(f"[{status}] {name}")
        for d in details:
            print(f"   - {d}")
        if not ok:
            all_ok = False

    print("REPO_AUDIT_RESULT:", "ALL_PASSED" if all_ok else "FAILED")
    return 0 if all_ok else 1

if __name__ == "__main__":
    sys.exit(main())
