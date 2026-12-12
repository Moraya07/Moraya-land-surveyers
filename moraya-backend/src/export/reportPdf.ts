import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib';

import { formatBillAmount } from '../lib/money';
import type {
  ReportColumn,
  ReportCompany,
  ReportResult,
} from '../reports/core';

import {
  embedReportFonts,
  type FontFace,
  type ReportFonts,
} from './fonts';
import { LOGO_HEIGHT, LOGO_WIDTH, logoPngBytes } from './logo';
import {
  bankSheetLines,
  billStamp,
  columnLabel,
  formatCellText,
  hasTotalsRow,
  isMoneyKey,
  reportTitle,
  subjectEntries,
  summaryEntries,
  summaryLabel,
  visibleFilters,
  type CellValue,
} from './reportFormat';

/**
 * Report PDF. ONE layout for every report, taken from the "BILL 1" sheet
 * (BILL_SPEC.md) and drawn in the same order as the on-screen template and the
 * Excel export: letterhead (Times, pink name, blue address lines, thick rule)
 * -> title box -> details box (Period, subject, filters; Date / time / tag on
 * the right) -> table (centred header, medium frame, thin inner lines, boxed
 * bold total row, header repeated on every page) -> Summary and dashed Pending
 * boxes -> notes -> signature (company name, picture) -> BANK DETAILS ->
 * footer (thick navy rule, bold note, bold italic Email Id-).
 *
 * Letterhead, bank and footer use Times like the sheet; the details and the
 * table use Noto Sans + Noto Sans Devanagari (Calibri on the sheet), so
 * Marathi data prints. Text that Times cannot draw falls back to Noto. Every
 * piece of text is wrapped to the width it is drawn in. The signature, bank
 * and footer blocks are kept together: they move to the next page as a whole,
 * never cut. Money is plain digits like the bill (35000, 12500.50).
 */

const MARGIN = 40;
const FOOTER_RESERVE = 22;
const INK = rgb(0.067, 0.067, 0.067);
const RULE = rgb(0.667, 0.667, 0.667);
const BOX = rgb(0.733, 0.733, 0.733);
const BLACK = rgb(0, 0, 0);
const GREY = rgb(0.35, 0.35, 0.35);
const PINK = rgb(1, 0, 0.4); // FFFF0066 on the sheet
const BLUE = rgb(0.2, 0.4, 1); // FF3366FF
const NAVY = rgb(0.125, 0.22, 0.392); // 203864
const MEDIUM = 1.5;
const THIN = 0.5;
const THICK = 3;

const CELL_PAD_X = 6;
const CELL_PAD_Y = 5;
const LINE = 1.3;

function isDevanagari(cp: number): boolean {
  return (
    (cp >= 0x900 && cp <= 0x97f) ||
    cp === 0x200c ||
    cp === 0x200d ||
    cp === 0x20b9
  );
}

interface Run {
  text: string;
  font: PDFFont;
}

/** Split text into runs, each drawn with a font that has its glyphs. */
function runsOf(text: string, face: FontFace): Run[] {
  const runs: Run[] = [];

  for (const char of text) {
    const cp = char.codePointAt(0) ?? 63;
    let font: PDFFont;
    let out = char;

    if (isDevanagari(cp) && face.devaSet.has(cp)) {
      font = face.deva;
    } else if (face.latinSet.has(cp)) {
      font = face.latin;
    } else if (face.devaSet.has(cp)) {
      font = face.deva;
    } else {
      font = face.latin;
      out = '?';
    }

    const last = runs[runs.length - 1];

    if (last && last.font === font) {
      last.text += out;
    } else {
      runs.push({ text: out, font });
    }
  }

  return runs;
}

/** Collapse whitespace and drop control characters. */
function safe(value: string): string {
  return value
    .replace(/\u00A0/g, ' ')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function widthOf(text: string, face: FontFace, size: number): number {
  let total = 0;

  for (const run of runsOf(text, face)) {
    total += run.font.widthOfTextAtSize(run.text, size);
  }

  return total;
}

/** Longest prefix of `word` (at least one character) that fits. */
function fitPrefix(
  word: string,
  face: FontFace,
  size: number,
  maxWidth: number,
): number {
  const chars = [...word];
  let low = 1;
  let high = chars.length;

  while (low < high) {
    const middle = Math.ceil((low + high) / 2);

    if (widthOf(chars.slice(0, middle).join(''), face, size) <= maxWidth) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }

  return low;
}

function wrap(
  value: string,
  face: FontFace,
  size: number,
  maxWidth: number,
): string[] {
  const text = safe(value);

  if (!text) {
    return [''];
  }

  const width = Math.max(maxWidth, 4);
  const lines: string[] = [];
  let current = '';

  for (const word of text.split(' ')) {
    let piece = word;

    // Break a single word that is wider than the column.
    while (widthOf(piece, face, size) > width && [...piece].length > 1) {
      const cut = fitPrefix(piece, face, size, width);
      const chars = [...piece];

      if (current) {
        lines.push(current);
        current = '';
      }

      lines.push(chars.slice(0, cut).join(''));
      piece = chars.slice(cut).join('');
    }

    const candidate = current ? `${current} ${piece}` : piece;

    if (current && widthOf(candidate, face, size) > width) {
      lines.push(current);
      current = piece;
    } else {
      current = candidate;
    }
  }

  if (current) {
    lines.push(current);
  }

  return lines.length > 0 ? lines : [''];
}

class Canvas {
  readonly document: PDFDocument;
  readonly fonts: ReportFonts;
  readonly landscape: boolean;
  readonly pageWidth: number;
  readonly pageHeight: number;
  readonly pages: PDFPage[] = [];
  page!: PDFPage;
  logo: PDFImage | null = null;

  constructor(
    document: PDFDocument,
    fonts: ReportFonts,
    landscape: boolean,
  ) {
    this.document = document;
    this.fonts = fonts;
    this.landscape = landscape;
    this.pageWidth = landscape ? PageSizes.A4[1] : PageSizes.A4[0];
    this.pageHeight = landscape ? PageSizes.A4[0] : PageSizes.A4[1];
  }

  get contentWidth(): number {
    return this.pageWidth - MARGIN * 2;
  }

  get bottomLimit(): number {
    return this.pageHeight - MARGIN - FOOTER_RESERVE;
  }

  newPage(): void {
    this.page = this.document.addPage([
      this.pageWidth,
      this.pageHeight,
    ]);
    this.pages.push(this.page);
  }

  text(
    value: string,
    x: number,
    top: number,
    size: number,
    face: FontFace,
    color = INK,
  ): void {
    const text = safe(value);

    if (!text) {
      return;
    }

    let cursor = x;

    for (const run of runsOf(text, face)) {
      this.page.drawText(run.text, {
        x: cursor,
        y: this.pageHeight - top - size * 0.92,
        size,
        font: run.font,
        color,
      });

      cursor += run.font.widthOfTextAtSize(run.text, size);
    }
  }

  textRight(
    value: string,
    right: number,
    top: number,
    size: number,
    face: FontFace,
    color = INK,
  ): void {
    const text = safe(value);

    this.text(
      text,
      right - widthOf(text, face, size),
      top,
      size,
      face,
      color,
    );
  }

  hLine(
    x1: number,
    x2: number,
    top: number,
    thickness: number,
    color = RULE,
  ): void {
    this.page.drawLine({
      start: { x: x1, y: this.pageHeight - top },
      end: { x: x2, y: this.pageHeight - top },
      thickness,
      color,
    });
  }

  box(
    x: number,
    top: number,
    width: number,
    height: number,
    color = BOX,
    dashed = false,
  ): void {
    this.page.drawRectangle({
      x,
      y: this.pageHeight - top - height,
      width,
      height,
      borderColor: color,
      borderWidth: 0.5,
      ...(dashed ? { borderDashArray: [3, 2] } : {}),
    });
  }
}

/** Table font sizes tried from largest to smallest until the columns fit. */
const TABLE_SIZES = [10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5];

interface ColumnLayout {
  size: number;
  widths: number[];
}

function nowrapColumn(column: ReportColumn): boolean {
  return (
    column.type === 'money' ||
    column.type === 'number' ||
    column.type === 'date'
  );
}

function layoutColumns(
  canvas: Canvas,
  result: ReportResult,
  rows: Array<Record<string, CellValue>>,
  text: (column: ReportColumn, row: Record<string, CellValue>) => string,
): ColumnLayout {
  const available = canvas.contentWidth;
  const pad = CELL_PAD_X * 2 + 1;
  const { regular, bold } = canvas.fonts;

  const measure = (
    size: number,
  ): { min: number[]; preferred: number[] } => {
    const min: number[] = [];
    const preferred: number[] = [];

    result.columns.forEach((column) => {
      const label = safe(columnLabel(column));
      // Header words and normal data words must stay whole. Absurdly long
      // unbroken tokens may break, so they cannot starve the other columns.
      const headWord = Math.max(
        ...label.split(' ').map((word) => widthOf(word, bold, size)),
      );
      let dataWord = 0;
      let longestText = widthOf(label, bold, size);

      for (const row of rows) {
        const value = safe(text(column, row));

        longestText = Math.max(longestText, widthOf(value, regular, size));

        for (const word of value.split(' ')) {
          dataWord = Math.max(dataWord, widthOf(word, regular, size));
        }
      }

      const wordCap = 12 * size;

      min.push(
        (nowrapColumn(column)
          ? Math.max(longestText, headWord)
          : Math.max(
              headWord,
              column.type === 'status' ? dataWord : Math.min(dataWord, wordCap),
            )) + pad,
      );
      preferred.push(Math.min(longestText, 230) + pad);
    });

    return { min, preferred };
  };

  let chosen = TABLE_SIZES[TABLE_SIZES.length - 1] as number;
  let layout = measure(chosen);

  for (const size of TABLE_SIZES) {
    const candidate = measure(size);
    const minTotal = candidate.min.reduce((a, b) => a + b, 0);

    if (minTotal <= available) {
      chosen = size;
      layout = candidate;
      break;
    }
  }

  const { min, preferred } = layout;
  const minTotal = min.reduce((a, b) => a + b, 0);
  const preferredTotal = preferred.reduce((a, b) => a + b, 0);

  if (minTotal >= available) {
    // Last resort: shrink every column evenly. Text still wraps inside it.
    return {
      size: chosen,
      widths: min.map((value) => (value * available) / minTotal),
    };
  }

  if (preferredTotal <= available) {
    const extra = (available - preferredTotal) / preferred.length;

    return {
      size: chosen,
      widths: preferred.map((value) => value + extra),
    };
  }

  const room = available - minTotal;
  const wanted = preferred.map((value, index) =>
    Math.max(0, value - (min[index] ?? 0)),
  );
  const wantedTotal = wanted.reduce((a, b) => a + b, 0) || 1;

  return {
    size: chosen,
    widths: min.map(
      (value, index) => value + (room * (wanted[index] ?? 0)) / wantedTotal,
    ),
  };
}

/** Text the standard (Times) fonts can draw; anything else goes to Noto. */
function isLatin(value: string): boolean {
  return /^[\x20-\xFF]*$/.test(value);
}

/** Greedy wrap for a standard font; long words are cut by character. */
function wrapPlain(
  value: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const words = safe(value).split(' ').filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    let piece = word;

    while (
      font.widthOfTextAtSize(piece, size) > maxWidth &&
      piece.length > 1
    ) {
      let cut = piece.length - 1;

      while (cut > 1 && font.widthOfTextAtSize(piece.slice(0, cut), size) > maxWidth) {
        cut -= 1;
      }

      if (current) {
        lines.push(current);
        current = '';
      }

      lines.push(piece.slice(0, cut));
      piece = piece.slice(cut);
    }

    const candidate = current ? `${current} ${piece}` : piece;

    if (current && font.widthOfTextAtSize(candidate, size) > maxWidth) {
      lines.push(current);
      current = piece;
    } else {
      current = candidate;
    }
  }

  if (current) {
    lines.push(current);
  }

  return lines;
}

interface Serif {
  regular: PDFFont;
  bold: PDFFont;
  boldItalic: PDFFont;
}

function alignOf(column: ReportColumn): 'left' | 'right' | 'center' {
  if (column.type === 'money') {
    return 'right';
  }

  // Counts are right aligned unless the report centres them (Sr. No.).
  if (column.type === 'number') {
    return column.align === 'center' ? 'center' : 'right';
  }

  return column.align;
}

async function embedSignature(
  document: PDFDocument,
  image: ReportResult['signatureImage'],
): Promise<PDFImage | null> {
  if (!image || image.bytes.length === 0) {
    return null;
  }

  try {
    if (image.contentType === 'image/png') {
      return await document.embedPng(image.bytes);
    }

    if (image.contentType === 'image/jpeg') {
      return await document.embedJpg(image.bytes);
    }
  } catch {
    return null;
  }

  // WebP: pdf-lib cannot embed it. The report is drawn without the picture.
  return null;
}

/** Plain digits like the bill; "-" for an empty cell. */
function moneyText(value: CellValue): string {
  return typeof value === 'number' && Number.isSafeInteger(value)
    ? formatBillAmount(value)
    : '-';
}

export async function renderReportPdf(
  result: ReportResult,
  fallbackCompany?: { name: string; address: string },
): Promise<Uint8Array> {
  const company: ReportCompany | null =
    result.company ??
    (fallbackCompany
      ? {
          name: fallbackCompany.name,
          servicesLine: '',
          address: fallbackCompany.address,
          mobiles: [],
          pan: '',
          email: '',
          gstin: null,
        }
      : null);

  const document = await PDFDocument.create();
  const title = reportTitle(result);

  document.setTitle(`${title} ${result.period.label}`.trim());
  document.setProducer('Moraya Land Surveyors');

  const canvas = new Canvas(
    document,
    await embedReportFonts(document),
    result.columns.length > 6,
  );
  const serif: Serif = {
    regular: await document.embedFont(StandardFonts.TimesRoman),
    bold: await document.embedFont(StandardFonts.TimesRomanBold),
    boldItalic: await document.embedFont(StandardFonts.TimesRomanBoldItalic),
  };

  try {
    canvas.logo = await document.embedPng(logoPngBytes());
  } catch {
    canvas.logo = null;
  }

  const signature = await embedSignature(document, result.signatureImage);
  const { regular, bold } = canvas.fonts;
  const contentWidth = canvas.contentWidth;
  const left = MARGIN;
  const right = MARGIN + contentWidth;

  /* ---- drawing helpers ---- */
  const hLine = (x1: number, x2: number, y: number, w: number, color = BLACK) =>
    canvas.page.drawLine({
      start: { x: x1, y: canvas.pageHeight - y },
      end: { x: x2, y: canvas.pageHeight - y },
      thickness: w,
      color,
    });

  const vLine = (x: number, y1: number, y2: number, w: number) =>
    canvas.page.drawLine({
      start: { x, y: canvas.pageHeight - y1 },
      end: { x, y: canvas.pageHeight - y2 },
      thickness: w,
      color: BLACK,
    });

  /**
   * Times text (like the sheet's letterhead / bank / footer). Text Times
   * cannot draw (Marathi) is drawn with Noto instead, so it is never lost.
   */
  const serifWidth = (text: string, font: PDFFont, face: FontFace, size: number) =>
    isLatin(text)
      ? font.widthOfTextAtSize(text, size)
      : widthOf(text, face, size);

  const serifText = (
    text: string,
    x: number,
    top: number,
    size: number,
    font: PDFFont,
    face: FontFace,
    color = BLACK,
  ): void => {
    if (!safe(text)) {
      return;
    }

    if (isLatin(text)) {
      canvas.page.drawText(safe(text), {
        x,
        y: canvas.pageHeight - top - size * 0.82,
        size,
        font,
        color,
      });
    } else {
      canvas.text(text, x, top, size, face, color);
    }
  };

  const serifCentered = (
    text: string,
    x1: number,
    x2: number,
    top: number,
    size: number,
    font: PDFFont,
    face: FontFace,
    color = BLACK,
  ): void => {
    const clean = safe(text);

    serifText(
      clean,
      x1 + Math.max(0, (x2 - x1 - serifWidth(clean, font, face, size)) / 2),
      top,
      size,
      font,
      face,
      color,
    );
  };

  const serifWrap = (
    text: string,
    font: PDFFont,
    face: FontFace,
    size: number,
    width: number,
  ): string[] =>
    isLatin(text) ? wrapPlain(text, font, size, width) : wrap(text, face, size, width);

  /* ---- formatting of the table ---- */
  const cellText = (
    column: ReportColumn,
    row: Record<string, CellValue>,
  ): string => {
    const value = row[column.key];

    if (value === '' || value === undefined) {
      return value === '' ? '' : '-';
    }

    // A label (the "Total" word) in a number or money column stays as text.
    if (typeof value === 'string' && column.type !== 'date' && column.type !== 'status') {
      return value;
    }

    return column.type === 'money'
      ? moneyText(value ?? null)
      : formatCellText(column, value ?? null);
  };

  const showTotals = hasTotalsRow(result);
  const totalsRow: Record<string, CellValue> = {};

  result.columns.forEach((column, index) => {
    const value = result.totals[column.key];

    totalsRow[column.key] =
      value !== undefined ? value : index === 0 ? 'Total' : '';
  });

  const { size: tableSize, widths } = layoutColumns(
    canvas,
    result,
    showTotals ? [...result.rows, totalsRow] : result.rows,
    cellText,
  );
  const lineHeight = tableSize * LINE;
  const columnX: number[] = [];

  widths.reduce((x, width) => {
    columnX.push(x);

    return x + width;
  }, left);

  const tableRight = left + widths.reduce((a, b) => a + b, 0);

  canvas.newPage();

  let top = MARGIN;

  /* ---- Letterhead (sheet rows 2-6) ---- */
  const companyName = (company?.name.trim() || 'MORAYA LAND SURVEYORS').toUpperCase();
  const logoHeight = 46;

  if (canvas.logo) {
    canvas.page.drawImage(canvas.logo, {
      x: left,
      y: canvas.pageHeight - top - logoHeight,
      width: (logoHeight * LOGO_WIDTH) / LOGO_HEIGHT,
      height: logoHeight,
    });
  }

  serifCentered(companyName, left, right, top + 2, 22, serif.bold, bold, PINK);
  top += 34;

  const centered = (
    text: string,
    font: PDFFont,
    face: FontFace,
    color = BLACK,
  ): void => {
    for (const line of serifWrap(text, font, face, 12, contentWidth)) {
      serifCentered(line, left, right, top, 12, font, face, color);
      top += 15;
    }
  };

  if (company?.servicesLine.trim()) {
    centered(company.servicesLine, serif.bold, bold);
  }

  if (company?.address.trim()) {
    centered(company.address, serif.regular, regular, BLUE);
  }

  const mobiles = (company?.mobiles ?? []).filter((mobile) => mobile.trim());

  if (mobiles.length > 0) {
    centered(`Mobile :- ${mobiles.join(' - ')}`, serif.regular, regular, BLUE);
  }

  const taxLine = [
    company?.pan.trim() ? `PAN No. : ${company.pan.trim()}` : '',
    company?.gstin ? `GSTIN : ${company.gstin}` : '',
  ]
    .filter(Boolean)
    .join('     ');

  if (taxLine) {
    centered(taxLine, serif.regular, regular, BLUE);
  }

  top += 3;
  hLine(left, right, top, THICK);
  top += THICK + 26; // rows 7-10 of the sheet are empty

  /* ---- Title box (sheet row 11) ---- */
  const titleText = title.toUpperCase();
  let titleSize = 14;

  while (
    titleSize > 9 &&
    serifWidth(titleText, serif.bold, bold, titleSize) > contentWidth - 16
  ) {
    titleSize -= 0.5;
  }

  const titleLines = serifWrap(titleText, serif.bold, bold, titleSize, contentWidth - 16);
  const titleHeight = Math.max(22, titleLines.length * (titleSize + 4) + 6);
  const frameTop = top;

  hLine(left, right, top, MEDIUM);
  titleLines.forEach((line, index) => {
    serifCentered(line, left, right, top + 5 + index * (titleSize + 4), titleSize, serif.bold, bold);
  });
  top += titleHeight;
  hLine(left, right, top, MEDIUM);

  /* ---- Details box (sheet rows 12-13) ---- */
  const stamp = billStamp(result.generatedAt);
  const detailLines: Array<[string, string]> = [
    ['Period', result.period.label],
    ...subjectEntries(result),
    ...visibleFilters(result),
  ];
  const rightWidth = Math.min(170, contentWidth * 0.3);
  const rightX = right - rightWidth;
  const labelWidth = Math.min(
    130,
    Math.max(...detailLines.map(([label]) => widthOf(`${label}:`, bold, 9.5))) + 10,
  );
  const valueX = left + 6 + labelWidth;
  const valueWidth = rightX - valueX - 6;
  const rightLines = [
    { text: stamp.date ? `Date-${stamp.date}` : '', size: 12 },
    { text: stamp.time, size: 11 },
    { text: result.official ? 'OFFICIAL' : 'NOT OFFICIAL', size: 11 },
  ];
  const detailRows = Math.max(detailLines.length, rightLines.length);

  for (let index = 0; index < detailRows; index += 1) {
    const line = detailLines[index];
    const valueLines = line ? wrap(line[1], bold, 9.5, valueWidth) : [''];
    const height = Math.max(16, valueLines.length * 12.5 + 4);

    if (line) {
      canvas.text(`${line[0]}:`, left + 6, top + 3, 9.5, bold, BLACK);
      valueLines.forEach((value, valueIndex) => {
        canvas.text(value, valueX, top + 3 + valueIndex * 12.5, 9.5, bold, BLACK);
      });
    }

    const right1 = rightLines[index];

    if (right1?.text) {
      serifCentered(right1.text, rightX, right, top + 3, right1.size, serif.bold, bold);
    }

    top += height;
  }

  // Side lines of the title + details frame (medium), bottom line = table top.
  vLine(left, frameTop, top, MEDIUM);
  vLine(right, frameTop, top, MEDIUM);

  /* ---- Table (sheet rows 14-16) ---- */
  let headerHeight = 0;

  const rowFrame = (y1: number, y2: number): void => {
    for (let index = 0; index <= columnX.length; index += 1) {
      const x = index === columnX.length ? tableRight : (columnX[index] ?? left);
      const outer = index === 0 || index === columnX.length;

      vLine(x, y1, y2, outer ? MEDIUM : THIN);
    }
  };

  const cellLines = (
    column: ReportColumn,
    index: number,
    value: string,
    face: FontFace,
  ): string[] =>
    nowrapColumn(column)
      ? [safe(value)]
      : wrap(value, face, tableSize, (widths[index] ?? 0) - CELL_PAD_X * 2);

  const drawCells = (lines: string[][], face: FontFace): void => {
    result.columns.forEach((column, index) => {
      const x = columnX[index] ?? left;
      const width = widths[index] ?? 0;
      const align = alignOf(column);

      (lines[index] ?? []).forEach((line, lineIndex) => {
        const lineTop = top + CELL_PAD_Y + lineIndex * lineHeight;

        if (align === 'right') {
          canvas.textRight(line, x + width - CELL_PAD_X, lineTop, tableSize, face, BLACK);
        } else if (align === 'center') {
          canvas.text(line, x + (width - widthOf(line, face, tableSize)) / 2, lineTop, tableSize, face, BLACK);
        } else {
          canvas.text(line, x + CELL_PAD_X, lineTop, tableSize, face, BLACK);
        }
      });
    });
  };

  const heightOf = (lines: string[][]): number =>
    Math.max(1, ...lines.map((entry) => entry.length)) * lineHeight +
    CELL_PAD_Y * 2;

  const drawHeader = (): void => {
    const lines = result.columns.map((column, index) =>
      wrap(columnLabel(column), regular, tableSize, (widths[index] ?? 0) - CELL_PAD_X * 2),
    );
    const height = heightOf(lines);

    hLine(left, tableRight, top, MEDIUM);
    // Header cells are centred, not bold (like row 14 of the sheet).
    result.columns.forEach((column, index) => {
      const x = columnX[index] ?? left;
      const width = widths[index] ?? 0;

      (lines[index] ?? []).forEach((line, lineIndex) => {
        canvas.text(
          line,
          x + (width - widthOf(line, regular, tableSize)) / 2,
          top + CELL_PAD_Y + lineIndex * lineHeight,
          tableSize,
          regular,
          BLACK,
        );
      });
    });
    rowFrame(top, top + height);
    hLine(left, tableRight, top + height, MEDIUM);

    headerHeight = height;
    top += height;
  };

  const breakPage = (): void => {
    canvas.newPage();
    top = MARGIN;
    drawHeader();
  };

  const rowLines = (row: Record<string, CellValue>, face: FontFace): string[][] =>
    result.columns.map((column, index) => cellLines(column, index, cellText(column, row), face));

  const drawRow = (lines: string[][], face: FontFace, strong: boolean): void => {
    const height = heightOf(lines);

    drawCells(lines, face);
    rowFrame(top, top + height);

    if (strong) {
      hLine(left, tableRight, top, MEDIUM);
      hLine(left, tableRight, top + height, MEDIUM);
    } else {
      hLine(left, tableRight, top + height, THIN);
    }

    top += height;
  };

  /** A row that does not fit moves to the next page; a very tall row is split by lines. */
  const placeRow = (lines: string[][], face: FontFace, strong: boolean): void => {
    let remaining = lines;

    for (let guard = 0; guard < 200; guard += 1) {
      const available = canvas.bottomLimit - top;
      const freshPage = canvas.bottomLimit - MARGIN - headerHeight;

      if (heightOf(remaining) <= available) {
        drawRow(remaining, face, strong);

        return;
      }

      if (heightOf(remaining) <= freshPage) {
        breakPage();
        continue;
      }

      const fit = Math.floor((available - CELL_PAD_Y * 2) / lineHeight);

      if (fit < 1) {
        breakPage();
        continue;
      }

      drawRow(remaining.map((entry) => entry.slice(0, fit)), face, false);
      remaining = remaining.map((entry) => entry.slice(fit));

      if (remaining.every((entry) => entry.length === 0)) {
        return;
      }

      breakPage();
    }
  };

  // The table is as wide as the frame: fold any rounding into the right edge.
  if (tableRight < right - 0.5 || tableRight > right + 0.5) {
    const scale = contentWidth / (tableRight - left);

    widths.forEach((width, index) => {
      widths[index] = width * scale;
    });
    columnX.length = 0;
    widths.reduce((x, width) => {
      columnX.push(x);

      return x + width;
    }, left);
  }

  if (top + 70 > canvas.bottomLimit) {
    canvas.newPage();
    top = MARGIN;
  }

  drawHeader();

  if (result.rows.length === 0) {
    const message = 'No records for this period.';

    canvas.text(message, left + (contentWidth - widthOf(message, regular, 9)) / 2, top + 11, 9, regular, GREY);
    vLine(left, top, top + 30, MEDIUM);
    vLine(right, top, top + 30, MEDIUM);
    top += 30;
  }

  for (const row of result.rows) {
    placeRow(rowLines(row, regular), regular, false);
  }

  if (showTotals) {
    placeRow(rowLines(totalsRow, bold), bold, true);
  } else {
    hLine(left, right, top, MEDIUM);
  }

  /* ---- Summary and pending boxes ---- */
  const drawSummaryBox = (
    heading: string,
    entries: Array<[string, number]>,
    dashed: boolean,
  ): void => {
    const labelWidth2 = contentWidth * 0.62 - 20;
    const prepared = entries.map(([key, value]) => ({
      lines: wrap(summaryLabel(key), regular, 9.5, labelWidth2),
      value: isMoneyKey(key) ? formatBillAmount(value) : value.toLocaleString('en-IN'),
    }));
    const headingLines = wrap(heading, bold, 9.5, contentWidth - 20);
    const headingHeight = headingLines.length * 9.5 * LINE + 8;
    const rowHeights = prepared.map((entry) => entry.lines.length * 9.5 * LINE + 8);
    const boxHeight = 10 + headingHeight + rowHeights.reduce((a, b) => a + b, 0) + 2;

    if (top + 16 + boxHeight > canvas.bottomLimit) {
      canvas.newPage();
      top = MARGIN;
    } else {
      top += 16;
    }

    canvas.page.drawRectangle({
      x: left,
      y: canvas.pageHeight - top - boxHeight,
      width: contentWidth,
      height: boxHeight,
      borderColor: BLACK,
      borderWidth: dashed ? 1 : MEDIUM,
      ...(dashed ? { borderDashArray: [4, 3] } : {}),
    });

    headingLines.forEach((line, index) => {
      canvas.text(line, left + 10, top + 8 + index * 9.5 * LINE, 9.5, bold, BLACK);
    });

    let y = top + 8 + headingHeight;

    prepared.forEach((entry, index) => {
      entry.lines.forEach((line, lineIndex) => {
        canvas.text(line, left + 10, y + 3 + lineIndex * 9.5 * LINE, 9.5, regular, BLACK);
      });
      canvas.textRight(entry.value, right - 10, y + 3, 9.5, bold, BLACK);

      if (index < prepared.length - 1) {
        hLine(left + 10, right - 10, y + (rowHeights[index] ?? 0) - 1, THIN, rgb(0.75, 0.75, 0.75));
      }

      y += rowHeights[index] ?? 0;
    });

    top += boxHeight;
  };

  const summary = summaryEntries(result);

  if (summary.length > 0) {
    drawSummaryBox('Summary', summary, false);
  }

  if (result.pending && Object.keys(result.pending).length > 0) {
    drawSummaryBox('Pending (not included in totals)', Object.entries(result.pending), true);
  }

  /* ---- Notes ---- */
  if (result.notes.length > 0) {
    top += 14;

    for (const note of result.notes) {
      const lines = wrap(note, regular, 9, contentWidth - 16);

      lines.forEach((line, index) => {
        if (top + 9 * LINE > canvas.bottomLimit) {
          canvas.newPage();
          top = MARGIN;
        }

        if (index === 0) {
          canvas.text('-', left + 4, top, 9, regular, BLACK);
        }

        canvas.text(line, left + 16, top, 9, regular, BLACK);
        top += 9 * LINE;
      });

      top += 4;
    }
  }

  /* ---- Signature + bank + footer: kept together, never cut ---- */
  const signatureBox = 56;
  const bankLineHeight = 15;
  const bankIndent = 40;
  const bankRows: Array<{ text: string; indent: number }> = [];

  for (const line of bankSheetLines(result.bank, 10_000)) {
    const pieces = serifWrap(
      line.text,
      serif.regular,
      regular,
      11,
      contentWidth - bankIndent,
    );

    pieces.forEach((text, index) => {
      bankRows.push({ text, indent: index === 0 ? 0 : bankIndent });
    });
  }

  const note = result.contactNote?.trim() ?? '';
  const noteLines = note ? serifWrap(note, serif.bold, bold, 11, contentWidth) : [];
  const email = company?.email.trim() ?? '';
  const footerHeight = THICK + 6 + noteLines.length * 14 + (email ? 16 : 0);
  const blockHeight =
    18 + signatureBox + 6 + bankRows.length * bankLineHeight + 26 + footerHeight;

  top += 22;

  if (top + blockHeight > canvas.bottomLimit) {
    canvas.newPage();
    top = MARGIN;
  }

  const signLabel = companyName;

  serifText(signLabel, rightX, top, 11, serif.regular, regular);
  top += 18;

  if (signature) {
    const maxWidth = right - rightX - 5;
    const scale = Math.min(maxWidth / signature.width, signatureBox / signature.height);
    const drawWidth = signature.width * scale;
    const drawHeight = signature.height * scale;

    canvas.page.drawImage(signature, {
      x: rightX,
      y: canvas.pageHeight - top - drawHeight,
      width: drawWidth,
      height: drawHeight,
    });
  }

  top += signatureBox + 6;

  for (const row of bankRows) {
    serifText(row.text, left + row.indent, top, 11, serif.regular, regular);
    top += bankLineHeight;
  }

  top += 26;
  hLine(left, right, top, THICK, NAVY);
  top += THICK + 3;

  for (const line of noteLines) {
    serifText(line, left, top, 11, serif.bold, bold, NAVY);
    top += 14;
  }

  if (email) {
    serifCentered(`Email Id-     ${email}`, left, right, top, 11, serif.boldItalic, bold, NAVY);
  }

  /* ---- Page numbers (only when there is more than one page) ---- */
  if (canvas.pages.length > 1) {
    canvas.pages.forEach((page, index) => {
      canvas.page = page;
      canvas.textRight(
        `Page ${index + 1} of ${canvas.pages.length}`,
        right,
        canvas.pageHeight - 30,
        7,
        regular,
        GREY,
      );
    });
  }

  return document.save();
}
