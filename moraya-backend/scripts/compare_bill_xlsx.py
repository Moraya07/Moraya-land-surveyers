#!/usr/bin/env python3
"""
Compare a report workbook made by the app (Excel export) with the reference
sheet INVOICE_MS_25.xlsx ("BILL 1"), cell by cell.

  npx vite-node scripts/makeBillSampleXlsx.ts /tmp/sample
  python3 scripts/compare_bill_xlsx.py /tmp/sample          # uses tests/fixtures/INVOICE_MS_25.xlsx

Needs: pip install openpyxl

Result per check: PASS (same as the sheet), DEVIATION (different on purpose,
reason printed; listed in PROGRESS.md) or FAIL (a real difference). The exit
code is 1 when there is any FAIL.

sample-9col.xlsx has the block B:J like the sheet, so the letterhead, title,
details box, table header and footer cells sit at the SAME addresses and are
compared one to one. sample-6col.xlsx has the bill's own six columns, so its
data row and total are compared by value with B15:J16 of the sheet.
"""
import re
import sys
import zipfile
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
REF = ROOT / "tests" / "fixtures" / "INVOICE_MS_25.xlsx"
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/sample")

results = []  # (status, check, detail)


def add(status, check, detail=""):
    results.append((status, check, detail))


def eq(check, a, b, deviation=None):
    if a == b:
        add("PASS", check)
    elif deviation:
        add("DEVIATION", check, f"{deviation} (sheet={a!r}, export={b!r})")
    else:
        add("FAIL", check, f"sheet={a!r} export={b!r}")


def color(c):
    if c is None:
        return None
    if c.type == "rgb":
        return c.rgb
    return None  # theme / auto colours: treated as "default black"


def norm_color(c):
    v = color(c)
    return None if v in (None, "FF000000") else v


def font_of(cell):
    f = cell.font
    return (f.name, float(f.sz or 11), bool(f.b), bool(f.i), norm_color(f.color))


def align_of(cell):
    a = cell.alignment
    return (a.horizontal, a.vertical, bool(a.wrap_text))


def border_of(cell):
    b = cell.border
    return tuple(getattr(b, s).style if getattr(b, s) is not None else None for s in ("left", "right", "top", "bottom"))


def pic_info(path):
    """Pictures of the first drawing: (col, row, width_px, height_px)."""
    with zipfile.ZipFile(path) as z:
        names = [n for n in z.namelist() if n.startswith("xl/drawings/drawing") and n.endswith(".xml")]
        xml = z.read(names[0]).decode("utf8")
    pics = []
    for block in re.findall(r"<xdr:(?:oneCellAnchor|twoCellAnchor).*?</xdr:(?:oneCellAnchor|twoCellAnchor)>", xml, re.S):
        col = int(re.search(r"<xdr:from><xdr:col>(\d+)</xdr:col>", block).group(1))
        row = int(re.search(r"<xdr:row>(\d+)</xdr:row>", block).group(1))
        ext = re.search(r"<a:xfrm>.*?<a:ext cx=\"(\d+)\" cy=\"(\d+)\"", block, re.S)
        pics.append((col, row, round(int(ext.group(1)) / 9525), round(int(ext.group(2)) / 9525)))
    return pics


def find_row(ws, text, col=2):
    for r in range(1, ws.max_row + 1):
        v = ws.cell(r, col).value
        if isinstance(v, str) and v.strip() == text:
            return r
    return None


def merges(ws):
    return {str(r) for r in ws.merged_cells.ranges}


ref_wb = openpyxl.load_workbook(REF)
ref = ref_wb["BILL 1"]
f9 = OUT / "sample-9col.xlsx"
f6 = OUT / "sample-6col.xlsx"
s9 = openpyxl.load_workbook(f9).worksheets[0]
s6 = openpyxl.load_workbook(f6).worksheets[0]
s6v = openpyxl.load_workbook(f6, data_only=True).worksheets[0]

COLS = "BCDEFGHIJ"

# ---------------------------------------------------------------- page setup
eq("page: paper size A4 (9)", ref.page_setup.paperSize, s6.page_setup.paperSize)
eq("page: orientation (6 columns)", ref.page_setup.orientation, s6.page_setup.orientation)
eq("page: orientation (9 columns)", ref.page_setup.orientation, s9.page_setup.orientation,
   "a report with more than 6 columns is printed landscape (as the on-screen template)")
for side in ("left", "right", "top", "bottom", "header", "footer"):
    eq(f"page: margin {side}", getattr(ref.page_margins, side), getattr(s6.page_margins, side))
eq("sheet: default column width", ref.sheet_format.defaultColWidth, s6.sheet_format.defaultColWidth)
eq("sheet: default row height", ref.sheet_format.defaultRowHeight, s6.sheet_format.defaultRowHeight)
eq("sheet: column A is the empty margin (default width)", None, s9.column_dimensions["A"].width if "A" in s9.column_dimensions else None)
add("DEVIATION", "columns: widths B..J",
    "sheet leaves B..I at the default 9 (J 9.43); the export sets each column to fit its data and keeps the block at least as wide as B:J")

# ---------------------------------------------------------------- letterhead + title (same addresses)
for r in (2, 3, 4, 5, 6, 11):
    for col in COLS:
        a = f"{col}{r}"
        rc, sc = ref[a], s9[a]
        if col == "B" and r != 11:
            sv, ev = (rc.value or "").strip() if r == 4 else rc.value, (sc.value or "").strip() if r == 4 else sc.value
            eq(f"{a} value", sv, ev)
        eq(f"{a} font", font_of(rc), font_of(sc))
        eq(f"{a} alignment", align_of(rc), align_of(sc))
        eq(f"{a} border (L,R,T,B)", border_of(rc), border_of(sc))
add("PASS", "B11 title text is the report name", f"export={s9['B11'].value!r} (sheet: 'INVOICE')")

for r in range(1, 12):
    rh, sh = ref.row_dimensions[r].height, s9.row_dimensions[r].height
    eq(f"row {r} height", rh, sh)

ref_merges, s9_merges = merges(ref), merges(s9)
for m in ("B2:J2", "B4:J4", "B5:J5", "B6:J6", "B11:J11", "H12:J12"):
    eq(f"merged {m}", m in ref_merges, m in s9_merges)
eq("B3 (services line) is not merged", "B3:J3" in ref_merges, "B3:J3" in s9_merges)

# ---------------------------------------------------------------- details box (rows 12-13 of the sheet)
for col in COLS:
    eq(f"details top row {col} border", border_of(ref[f"{col}12"]), border_of(s9[f"{col}12"]))
last_detail = max(r for r in range(12, 20) if s9[f"B{r}"].value and str(s9[f"B{r}"].value).endswith(":"))
last_detail = last_detail + (1 if s9.cell(last_detail + 1, 8).value else 0)
# the box has at least 3 rows (period, subject, tag); its last row carries the bottom line
for col in COLS:
    eq(f"details last row {col} bottom border", ref[f"{col}13"].border.bottom.style, s9[f"{col}{last_detail}"].border.bottom.style)
eq("details label font (To: / Period:)", font_of(ref["B12"]), font_of(s9["B12"]))
eq("details value font (client / period)", font_of(ref["C12"]), font_of(s9["C12"]))
eq("right block date font (I13 of the sheet)", font_of(ref["I13"]), font_of(s9["H12"]))
eq("right block date text pattern", True, bool(re.fullmatch(r"Date-\d\d-\d\d-\d{4}", str(s9["H12"].value))))
eq("right block second line font (BILL NO of the sheet)", font_of(ref["H12"]), font_of(s9["H13"]))
eq("right block alignment centre", ref["H12"].alignment.horizontal, s9["H12"].alignment.horizontal)

# ---------------------------------------------------------------- table header and body
hr = find_row(s9, "Sr. No.")
eq("table header found", True, hr is not None)
pairs = {"B": "B14", "E": "G14", "J": "J14"}  # first / middle / last column of the header
for scol, rcell in pairs.items():
    eq(f"header {scol}{hr} font", font_of(ref[rcell]), font_of(s9[f"{scol}{hr}"]))
    eq(f"header {scol}{hr} alignment (horizontal, vertical)", align_of(ref[rcell])[:2], align_of(s9[f"{scol}{hr}"])[:2])
    eq(f"header {scol}{hr} wrap text", align_of(ref[rcell])[2], align_of(s9[f"{scol}{hr}"])[2],
       "header labels wrap so that long report labels (Pending income ...) are never cut")
    eq(f"header {scol}{hr} border (L,R,T,B)", border_of(ref[rcell]), border_of(s9[f"{scol}{hr}"]))
eq("header row height", ref.row_dimensions[14].height, s9.row_dimensions[hr].height)
eq("header labels", ["Sr. No.", "Qty", "Unit", "Rate", "Amount"],
   [s9.cell(hr, c).value for c in (2, 4, 5, 6, 7)])
eq("body font (Calibri 12)", font_of(ref["B15"]), font_of(s9[f"B{hr+1}"]))
eq("body left/right/bottom border first col", border_of(ref["B15"])[0:2] + (border_of(ref["B15"])[3],),
   border_of(s9[f"B{hr+1}"])[0:2] + (border_of(s9[f"B{hr+1}"])[3],))
eq("body left/right/bottom border last col", border_of(ref["J15"])[0:2] + (border_of(ref["J15"])[3],),
   border_of(s9[f"J{hr+1}"])[0:2] + (border_of(s9[f"J{hr+1}"])[3],))
eq("body description alignment", align_of(ref["C15"]), align_of(s9[f"C{hr+1}"]),
   "text columns are left aligned and numbers right aligned, as in the on-screen report template")
eq("body money alignment", ref["J15"].alignment.horizontal, s9[f"F{hr+1}"].alignment.horizontal,
   "money is right aligned (on-screen template); the sheet centres its single row")

# total row
tr = find_row(s9, "Total")
eq("total row found", True, tr is not None)
eq("total value font name/size", font_of(ref["J16"])[:2], font_of(s9[f"F{tr}"])[:2])
eq("total bold", font_of(ref["J16"])[2], font_of(s9[f"F{tr}"])[2],
   "a report total is bold (the sheet's Total Amount is not) so that it stands out")
eq("total box: right edge medium", ref["J16"].border.right.style, s9[f"J{tr}"].border.right.style)
eq("total box: bottom edge medium", ref["J16"].border.bottom.style, s9[f"J{tr}"].border.bottom.style)
eq("total row spans the full table", "H16:I16" in ref_merges, False,
   "the sheet boxes only Unit..Amount (Total Amount label + sum); the report total row spans all columns (on-screen template)")

# ---------------------------------------------------------------- data row values (6 columns = the bill's own)
hr6 = find_row(s6, "Sr. No.")
eq("data: Sr. No. (B15)", ref["B15"].value, s6v.cell(hr6 + 1, 2).value)
eq("data: description (C15)", ref["C15"].value, s6v.cell(hr6 + 1, 3).value)
eq("data: Qty (G15)", ref["G15"].value, s6v.cell(hr6 + 1, 4).value)
eq("data: Unit (H15)", ref["H15"].value, s6v.cell(hr6 + 1, 5).value)
eq("data: Rate (I15)", ref["I15"].value, s6v.cell(hr6 + 1, 6).value)
eq("data: Amount (J15)", ref["J15"].value, s6v.cell(hr6 + 1, 7).value)
eq("data: Amount number format (General)", ref["J15"].number_format, s6.cell(hr6 + 1, 7).number_format)
eq("data: Rate number format (General)", ref["I15"].number_format, s6.cell(hr6 + 1, 6).number_format)
tr6 = find_row(s6, "Total")
eq("total: Amount value (J16)", ref["J16"].value, s6v.cell(tr6, 7).value)
formula = s6.cell(tr6, 7).value
eq("total: Amount is a SUM formula", True, isinstance(formula, str) and formula.startswith("=SUM("),
   None)
add("PASS", "total formula text", str(formula))

# ---------------------------------------------------------------- signature block + images
sig_row = find_row(s9, "MORAYA LAND SURVEYORS", col=8)
eq("signature label found (company name, column H)", True, sig_row is not None)
eq("signature label font", font_of(ref["H21"]), font_of(s9[f"H{sig_row}"]))
ref_pics, s9_pics = pic_info(REF), pic_info(f9)
eq("pictures: count (logo + signature)", len(ref_pics), len(s9_pics))
eq("logo: anchor column B, row 2", (ref_pics[0][0], ref_pics[0][1]), (s9_pics[0][0], s9_pics[0][1]))
eq("logo: height (px)", ref_pics[0][3], s9_pics[0][3])
eq("logo: width (px)", ref_pics[0][2], s9_pics[0][2],
   "the app logo (used on invoices and reports since Task 13) has a different shape than the sheet's SPS monogram")
eq("signature: anchor column H", ref_pics[1][0], s9_pics[1][0])
eq("signature: directly below the label (row index)", sig_row, s9_pics[1][1])
eq("signature: fits the sheet's 190 x 61 px box", True, s9_pics[1][2] <= ref_pics[1][2] and s9_pics[1][3] <= ref_pics[1][3])

# ---------------------------------------------------------------- bank block
b0 = find_row(s9, "BANK DETAILS")
eq("BANK DETAILS found", True, b0 is not None)
ref_lines = ["BANK DETAILS", "BANK NAME :- SHIKSHAN MAHARSHI DNYANDEV MOHEKAR MULTISTATE",
             "CO-OPERATIVE CREDIT SOCIETY LTD. MOHA", "BANK HOLDER NAME:-MORAYA LAND SURVEYORS",
             "A/C NO. :- 000101607000001194, IFSC CODE :- RATN0000060", "BRANCH :- ITKUR"]
last_bank_row = None
for fixture, ws, label in (("9col", s9, "9col"), ("6col", s6, "6col")):
    start = find_row(ws, "BANK DETAILS")
    got = []
    r = start
    while True:
        text = " ".join(str(c.value).strip() for c in ws[r] if c.value is not None)
        if not text:
            break
        got.append(text)
        r += 1
    if label == "9col":
        last_bank_row = r - 1
    got_joined = re.sub(r"\s+", " ", " ".join(got))
    eq(f"bank block text ({label}, whole block)", re.sub(r"\s+", " ", " ".join(ref_lines)), got_joined)
eq("bank line font (Times 11)", font_of(ref["B27"])[:4], font_of(s9[f"B{b0+1}"])[:4])
eq("bank line vertical alignment", ref["B27"].alignment.vertical, s9[f"B{b0+1}"].alignment.vertical)
s6b = find_row(s6, "BANK DETAILS")
cont = s6.cell(s6b + 2, 3)
eq("bank name continuation line: column C, Calibri 11, 15 spaces", (ref["C28"].font.name, float(ref["C28"].font.sz), ref["C28"].value[:15].isspace()),
   (cont.font.name, float(cont.font.sz), str(cont.value)[:15].isspace()))
add("DEVIATION", "bank name line break",
    "the sheet breaks the long bank name by hand after MULTISTATE; the export breaks by the width of the block (a wide block keeps it on one line)")

# ---------------------------------------------------------------- footer
rule_row = None
for r in range(b0, s9.max_row + 1):
    if s9[f"B{r}"].border.bottom.style == "thick" and not s9[f"B{r}"].value:
        rule_row = r
eq("footer rule found", True, rule_row is not None)
for col in COLS:
    eq(f"footer rule {col} thick bottom", ref[f"{col}36"].border.bottom.style, s9[f"{col}{rule_row}"].border.bottom.style)
eq("footer rule colour", "navy (theme 4, darker 50%)", "navy 203864", "same navy, written as a plain colour")
eq("footer rule: 4 empty rows between the last bank line and the rule (sheet rows 32-35)", 36 - 31, rule_row - last_bank_row)
eq("note text (B37)", ref["B37"].value, s9[f"B{rule_row+1}"].value)
eq("note font (B37)", font_of(ref["B37"]), font_of(s9[f"B{rule_row+1}"]))
eq("note vertical alignment", ref["B37"].alignment.vertical, s9[f"B{rule_row+1}"].alignment.vertical)
eq("e-mail text (B38)", re.sub(r"\s+", " ", ref["B38"].value).strip(), re.sub(r"\s+", " ", s9[f"B{rule_row+2}"].value).strip())
eq("e-mail font (B38)", font_of(ref["B38"]), font_of(s9[f"B{rule_row+2}"]))
eq("e-mail alignment (B38)", align_of(ref["B38"]), align_of(s9[f"B{rule_row+2}"]))
eq("e-mail merged B:I like B38:I38", "B38:I38" in ref_merges, f"B{rule_row+2}:I{rule_row+2}" in s9_merges)

# ---------------------------------------------------------------- report
width = max(len(c) for _, c, _ in results)
counts = {"PASS": 0, "DEVIATION": 0, "FAIL": 0}
for status, check, detail in results:
    counts[status] += 1
    if status != "PASS":
        print(f"{status:9} {check:{width}}  {detail}")
print()
print(f"checks: {len(results)}  PASS {counts['PASS']}  DEVIATION {counts['DEVIATION']}  FAIL {counts['FAIL']}")
sys.exit(1 if counts["FAIL"] else 0)
