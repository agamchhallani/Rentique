"""
TechMinds Terms & Conditions Automated Sync Utility (`sync_terms.py`)

Reads the master Word document (`TechMinds_Rental_Platform_Terms_and_Conditions.docx`),
extracts all metadata and 21 numbered clauses cleanly using Python stdlib (`zipfile` + XML),
and updates:
  1. frontend/checkout.html (#digital-rental-terms-box)
  2. frontend/terms.html    (between <!-- TECHMINDS_TERMS_MAIN_START --> and <!-- TECHMINDS_TERMS_MAIN_END -->)

Usage:
  python backend/python/sync_terms.py
  python backend/python/sync_terms.py --docx "../TechMinds_Rental_Platform_Terms_and_Conditions.docx"
"""

from __future__ import annotations

import argparse
import html
import re
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
CHECKOUT_HTML = ROOT_DIR / "frontend" / "html" / "booking" / "checkout.html"
TERMS_HTML = ROOT_DIR / "frontend" / "html" / "booking" / "terms.html"

DEFAULT_DOCX_CANDIDATES = [
    ROOT_DIR / "TechMinds_Rental_Platform_Terms_and_Conditions.docx",
    ROOT_DIR.parent / "TechMinds_Rental_Platform_Terms_and_Conditions.docx",
    ROOT_DIR.parent.parent / "TechMinds_Rental_Platform_Terms_and_Conditions.docx",
]

W_NS = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

def find_docx_path(explicit_path: str | None = None) -> Path:
    if explicit_path:
        p = Path(explicit_path)
        if not p.exists():
            raise FileNotFoundError(f"DOCX not found: {p}")
        return p
    for candidate in DEFAULT_DOCX_CANDIDATES:
        if candidate.exists():
            return candidate
    raise FileNotFoundError(
        "Could not locate TechMinds_Rental_Platform_Terms_and_Conditions.docx. "
        "Pass --docx <path> explicitly."
    )

def extract_paragraphs(docx_path: Path) -> list[str]:
    """Extract non-empty trimmed paragraphs cleanly from word/document.xml."""
    try:
        with zipfile.ZipFile(docx_path, "r") as zf:
            xml_bytes = zf.read("word/document.xml")
    except (zipfile.BadZipFile, KeyError, OSError) as exc:
        raise RuntimeError(f"Invalid or unreadable DOCX archive {docx_path}: {exc}") from exc

    root = ET.fromstring(xml_bytes)
    paragraphs: list[str] = []
    for p_el in root.iter(f"{W_NS}p"):
        texts = [t_el.text for t_el in p_el.iter(f"{W_NS}t") if t_el.text]
        joined = "".join(texts).strip()
        if joined:
            paragraphs.append(joined)
    return paragraphs

def parse_terms_structure(paragraphs: list[str]) -> dict:
    """Parse title, subtitle, effective/updated dates, intro notes, and numbered sections."""
    meta = {
        "title": "TERMS AND CONDITIONS",
        "platform": "TechMinds Rental Management Platform",
        "effectiveDate": "22 October 2026",
        "lastUpdated": "22 October 2026",
        "operatorText": "",
        "legalNote": "",
        "closingLine": "End of Terms and Conditions",
    }
    sections: list[dict] = []
    current_sec: dict | None = None

    for line in paragraphs:
        m = re.match(r"^(\d+)\.\s+(.+)$", line)
        if m:
            current_sec = {
                "num": int(m.group(1)),
                "heading": line,
                "title": m.group(2).strip(),
                "paragraphs": [],
            }
            sections.append(current_sec)
        elif line == "End of Terms and Conditions":
            meta["closingLine"] = line
        elif current_sec is None:
            if line == "TERMS AND CONDITIONS":
                meta["title"] = line
            elif line == "TechMinds Rental Management Platform":
                meta["platform"] = line
            elif line.startswith("Effective Date:"):
                meta["effectiveDate"] = line.split(":", 1)[1].strip()
            elif line.startswith("Last Updated:"):
                meta["lastUpdated"] = line.split(":", 1)[1].strip()
            elif line.startswith("Operator:"):
                meta["operatorText"] = line
            elif line.startswith("Important legal note:"):
                meta["legalNote"] = line
        else:
            current_sec["paragraphs"].append(line)

    return {"meta": meta, "sections": sections, "rawParagraphs": paragraphs}

def render_checkout_terms_box(paragraphs: list[str]) -> str:
    """Build the scrollable #digital-rental-terms-box HTML for checkout.html."""
    parts = [
        "                        <!-- Scrollable Contract Terms Box -->",
        '                        <div id="digital-rental-terms-box" style="background: var(--bg-muted); border: 1px solid var(--border-subtle); border-radius: var(--radius); padding: 16px; margin: 14px 0; max-height: 240px; overflow-y: auto; font-size: 0.82rem; line-height: 1.6; color: var(--text-muted);">',
    ]

    for line in paragraphs:
        esc = html.escape(line)
        if line == "TERMS AND CONDITIONS":
            parts.append(
                f'                            <h4 style="color: var(--text-main); margin-bottom: 2px; font-size: 0.95rem; letter-spacing: 0.02em;">{esc}</h4>'
            )
        elif line == "TechMinds Rental Management Platform":
            parts.append(
                f'                            <p style="color: var(--text-main); font-weight: 700; margin-bottom: 6px;">{esc}</p>'
            )
        elif line.startswith("Effective Date:") or line.startswith("Last Updated:"):
            label, rest = line.split(":", 1)
            parts.append(
                f'                            <p style="font-size: 0.78rem; color: var(--text-muted); margin-bottom: 4px;"><strong>{html.escape(label)}:</strong>{html.escape(rest)}</p>'
            )
        elif line.startswith("Operator:") or line.startswith("Important legal note:"):
            label, rest = line.split(":", 1)
            parts.append(
                f'                            <p style="margin-bottom: 10px;"><strong style="color: var(--text-main);">{html.escape(label)}:</strong>{html.escape(rest)}</p>'
            )
        elif re.match(r"^\d+\.\s+", line):
            parts.append(
                f'                            <h4 style="color: var(--text-main); margin: 12px 0 6px; font-size: 0.9rem;">{esc}</h4>'
            )
        elif line == "End of Terms and Conditions":
            parts.append(
                f'                            <p style="margin-top: 12px; font-weight: 700; color: var(--text-main);">{esc}</p>'
            )
        else:
            parts.append(
                f'                            <p style="margin-bottom: 8px;">{esc}</p>'
            )

    parts.append("                        </div>")
    return "\n".join(parts)

def render_terms_page_main(parsed: dict) -> str:
    """Build the full .terms-header-card + .terms-content-card HTML for terms.html."""
    meta = parsed["meta"]
    sections = parsed["sections"]

    op_label, op_rest = (meta["operatorText"].split(".", 1) + [""])[:2] if "." in meta["operatorText"] else ("Operator: TechMinds", "")
    op_html = (
        f"<strong>{html.escape(op_label)}.</strong>{html.escape(op_rest)}"
        if op_label
        else html.escape(meta["operatorText"])
    )

    legal_label, legal_rest = (meta["legalNote"].split(":", 1) + [""])[:2] if ":" in meta["legalNote"] else ("Important legal note", meta["legalNote"])
    legal_html = f"<strong>{html.escape(legal_label)}:</strong>{html.escape(legal_rest)}"

    lines = [
        "        <!-- TECHMINDS_TERMS_MAIN_START -->",
        "        <!-- Header Card -->",
        '        <div class="terms-header-card">',
        '            <span class="terms-badge">✦ Official Legal Governance &amp; Operating Agreement</span>',
        f'            <h1 class="terms-main-title">{html.escape(meta["title"])}</h1>',
        f'            <div class="terms-platform-title">{html.escape(meta["platform"])}</div>',
        '            <div class="terms-dates-meta">',
        f'                <strong>Effective Date:</strong> {html.escape(meta["effectiveDate"])} &nbsp;•&nbsp; <strong>Last Updated:</strong> {html.escape(meta["lastUpdated"])}',
        "            </div>",
        "        </div>",
        "",
        "        <!-- Terms Content Body Card -->",
        '        <div class="terms-content-card">',
        '            <div class="terms-intro-box">',
        f'                <p style="margin: 0;">{op_html}</p>',
        "            </div>",
        "",
        '            <div class="terms-legal-callout">',
        '                <div style="font-weight: 700; color: var(--gold-600); margin-bottom: 6px; display: flex; align-items: center; gap: 8px;">',
        '                    <span style="font-size: 1.1rem;">⚖️</span> Important legal note',
        "                </div>",
        f'                <p style="margin: 0;">{legal_html}</p>',
        "            </div>",
    ]

    for sec in sections:
        num = sec["num"]
        lines.append("")
        lines.append(f'            <!-- {html.escape(sec["heading"])} -->')
        lines.append(f'            <section class="terms-section" id="sec-{num}">')
        lines.append(
            f'                <h2 class="terms-sec-header"><span class="terms-sec-badge">{num}</span> {html.escape(sec["title"])}</h2>'
        )
        for p_idx, p_txt in enumerate(sec["paragraphs"]):
            if num == 21 and ":" in p_txt and not p_txt.startswith("By affirmatively"):
                lbl, val = p_txt.split(":", 1)
                lines.append(f"                <p><strong>{html.escape(lbl)}:</strong>{html.escape(val)}</p>")
            elif num == 21 and p_txt.startswith("By affirmatively"):
                lines.append(f'                <p style="margin-top: 14px; font-weight: 600;">{html.escape(p_txt)}</p>')
            else:
                lines.append(f"                <p>{html.escape(p_txt)}</p>")
            if num == 21 and p_idx == len(sec["paragraphs"]) - 1:
                lines.append(
                    '                <div style="margin-top: 18px; padding: 12px 18px; background: rgba(0,0,0,0.03); border-radius: 8px; text-align: center; font-size: 0.88rem; color: var(--text-muted); font-weight: 700;">'
                )
                lines.append(f'                    ✦ {html.escape(meta["closingLine"])} ✦')
                lines.append("                </div>")
        lines.append("            </section>")

    lines.append("        </div>")
    lines.append("        <!-- TECHMINDS_TERMS_MAIN_END -->")
    return "\n".join(lines)

def sync_checkout_html(paragraphs: list[str]) -> bool:
    content = CHECKOUT_HTML.read_text(encoding="utf-8")
    start_marker = "                        <!-- Scrollable Contract Terms Box -->"
    end_marker = "                        <!-- Contract Consent Checkbox -->"
    if start_marker not in content or end_marker not in content:
        raise RuntimeError("Missing terms box markers inside frontend/checkout.html")

    s_idx = content.index(start_marker)
    e_idx = content.index(end_marker, s_idx)
    new_box = render_checkout_terms_box(paragraphs)
    updated = content[:s_idx] + new_box + "\n\n" + content[e_idx:]
    changed = updated != content
    if changed:
        CHECKOUT_HTML.write_text(updated, encoding="utf-8")
    return changed

def sync_terms_html(parsed: dict) -> bool:
    content = TERMS_HTML.read_text(encoding="utf-8")
    start_marker = "        <!-- TECHMINDS_TERMS_MAIN_START -->"
    end_marker = "        <!-- TECHMINDS_TERMS_MAIN_END -->"
    if start_marker not in content or end_marker not in content:
        raise RuntimeError("Missing TECHMINDS_TERMS_MAIN markers inside frontend/terms.html")

    s_idx = content.index(start_marker)
    e_idx = content.index(end_marker, s_idx) + len(end_marker)
    new_main = render_terms_page_main(parsed)
    updated = content[:s_idx] + new_main + content[e_idx:]
    changed = updated != content
    if changed:
        TERMS_HTML.write_text(updated, encoding="utf-8")
    return changed

def main() -> None:
    parser = argparse.ArgumentParser(description="Sync TechMinds .docx Terms to checkout.html & terms.html")
    parser.add_argument("--docx", help="Optional path to TechMinds_Rental_Platform_Terms_and_Conditions.docx")
    args = parser.parse_args()

    docx_path = find_docx_path(args.docx)
    paragraphs = extract_paragraphs(docx_path)
    parsed = parse_terms_structure(paragraphs)

    changed_checkout = sync_checkout_html(paragraphs)
    changed_terms = sync_terms_html(parsed)

    print(
        f"SYNC_TERMS_OK | source={docx_path.name} | sections={len(parsed['sections'])} | "
        f"paragraphs={len(paragraphs)} | checkout_updated={changed_checkout} | terms_updated={changed_terms}"
    )

if __name__ == "__main__":
    main()
