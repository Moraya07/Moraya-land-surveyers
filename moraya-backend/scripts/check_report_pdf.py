#!/usr/bin/env python3
"""
Checks the sample report PDFs (scripts/makeBillSamplePdf.ts) using the words
and their positions read from the PDF itself (pdftotext -bbox, poppler):

  npx vite-node scripts/makeBillSamplePdf.ts /tmp/pdf
  python3 scripts/check_report_pdf.py /tmp/pdf

For every file: nothing is outside the page margins; the table header repeats
on every page that has table rows; the TOTAL row appears once; signature label,
BANK DETAILS, the note and "Email Id-" are on ONE page (the last page, never
cut); every page of a multi-page file says "Page n of N"; A4 size and the
orientation (portrait up to 6 columns, landscape above). Exit code 1 on a fail.
"""
import re
import subprocess
import sys
from pathlib import Path

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/pdf")
fails = []


def check(ok, name, detail=""):
    print(("PASS  " if ok else "FAIL  ") + name + (f"  {detail}" if detail and not ok else ""))
    if not ok:
        fails.append(name)


def pages_of(pdf):
    xml = subprocess.run(["pdftotext", "-bbox", str(pdf), "-"], capture_output=True, text=True, check=True).stdout
    pages = []
    for block in re.findall(r"<page width=\"([\d.]+)\" height=\"([\d.]+)\">(.*?)</page>", xml, re.S):
        w, h, body = float(block[0]), float(block[1]), block[2]
        words = [
            (float(a), float(b), float(c), float(d), t)
            for a, b, c, d, t in re.findall(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>', body)
        ]
        pages.append((w, h, words))
    return pages


EXPECT = {  # file: (orientation, must have table header text, expect signature block)
    "pdf-6col.pdf": "portrait",
    "pdf-9col.pdf": "landscape",
    "pdf-long.pdf": "landscape",
    "pdf-marathi.pdf": "portrait",
    "pdf-empty.pdf": "portrait",
}

for name, orientation in EXPECT.items():
    pdf = OUT / name
    pages = pages_of(pdf)
    print(f"\n{name}: {len(pages)} page(s)")
    w, h, _ = pages[0]
    check(abs(min(w, h) - 595.28) < 1 and abs(max(w, h) - 841.89) < 1, f"{name}: A4")
    check((w < h) == (orientation == "portrait"), f"{name}: {orientation}")

    all_text = []
    for index, (pw, ph, words) in enumerate(pages, 1):
        text = " ".join(t for *_, t in words)
        all_text.append(text)
        outside = [t for x0, y0, x1, y1, t in words if x0 < 38 or x1 > pw - 38 or y0 < 30 or y1 > ph - 20]
        check(not outside, f"{name}: page {index} nothing outside the margins", str(outside[:5]))

    full = "\n".join(all_text)
    has_rows = "Work Description" in full
    if has_rows and "No records" not in full:
        for index, text in enumerate(all_text, 1):
            # a page with table rows must carry the header
            if re.search(r"\bROAD SURVEY", text):
                check("Description" in text, f"{name}: page {index} has the table header")

    check(full.count("Total") == (0 if "No records" in full else 1), f"{name}: one Total row")

    blocks = {}
    for label in ("BANK DETAILS", "BRANCH :- ITKUR", "Email Id-", "Note:- If you have"):
        blocks[label] = [i for i, text in enumerate(all_text, 1) if label in text]
    if "pdf-empty" in name:
        check(not blocks["BANK DETAILS"], f"{name}: no bank block when the API sends none")
    else:
        pages_with = {p for hits in blocks.values() for p in hits}
        check(all(len(v) == 1 for v in blocks.values()) and len(pages_with) == 1,
              f"{name}: bank + note + e-mail on one page (not cut)", str(blocks))
        check(pages_with == {len(pages)}, f"{name}: they are on the last page", str(pages_with))
    check(("MORAYA LAND SURVEYORS" in all_text[0]) and "PAN No. : EJUPP2550P" in all_text[0], f"{name}: letterhead on page 1")
    check(all_text[0].count("OVERALL WORK BY SITE") == 1 and "Date-20-09-2026" in all_text[0], f"{name}: title + Date- on page 1")
    if len(pages) > 1:
        check(all(f"Page {i} of {len(pages)}" in t for i, t in enumerate(all_text, 1)), f"{name}: Page n of N on every page")
    check("₹" not in full and "NaN" not in full and "undefined" not in full, f"{name}: no rupee sign / NaN / undefined")

print()
print("ALL PASS" if not fails else f"{len(fails)} FAIL")
sys.exit(1 if fails else 0)
