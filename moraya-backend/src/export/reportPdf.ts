import {
  PDFDocument,
  PageSizes,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib';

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
import { embedSignature } from './signatureEmbed';
import {
  bankDetailLines,
  columnLabel,
  companyLines,
  footerEmail,
  formatCellText,
  formatGeneratedAt,
  formatSummaryValue,
  hasTotalsRow,
  reportTitle,
  subjectEntries,
  summaryEntries,
  summaryLabel,
  visibleFilters,
  type CellValue,
} from './reportFormat';

/**
 * Report PDF. Mirrors the on-screen report (ReportDocument + print.css):
 * letterhead with logo and red rule, title with status tag, period line,
 * subject box, filters, table with repeating header and totals row,
 * summary / pending boxes, notes and a running footer.
 *
 * Text is drawn with Noto Sans plus Noto Sans Devanagari, so Marathi data
 * and the rupee sign print correctly. Every piece of text is wrapped to the
 * width it is drawn in, so nothing can run outside its box or the page.
 */

const MARGIN = 40;
const FOOTER_RESERVE = 34;
const RED = rgb(215 / 255, 31 / 255, 38 / 255);
const INK = rgb(0.067, 0.067, 0.067);
const TEXT_2 = rgb(0.133, 0.133, 0.133);
const MUTED = rgb(0.27, 0.27, 0.27);
const LABEL = rgb(0.333, 0.333, 0.333);
const RULE = rgb(0.667, 0.667, 0.667);
const RULE_SOFT = rgb(0.816, 0.816, 0.816);
const RULE_HEAD = rgb(0.4, 0.4, 0.4);
const RULE_TOTAL = rgb(0.333, 0.333, 0.333);
const BOX = rgb(0.733, 0.733, 0.733);
const MONEY_PREFIX = '₹';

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

function drawLetterhead(
  canvas: Canvas,
  company: ReportCompany | null,
  top: number,
): number {
  const { regular, bold } = canvas.fonts;
  const logoHeight = 52;
  const logoWidth = (logoHeight * LOGO_WIDTH) / LOGO_HEIGHT;
  const textLeft = MARGIN + logoWidth + 12;
  const textWidth = canvas.pageWidth - MARGIN - textLeft;

  if (canvas.logo) {
    canvas.page.drawImage(canvas.logo, {
      x: MARGIN,
      y: canvas.pageHeight - top - logoHeight,
      width: logoWidth,
      height: logoHeight,
    });
  }

  const name = (company?.name.trim() || 'MORAYA LAND SURVEYORS').toUpperCase();
  let y = top + 1;

  for (const part of wrap(name, bold, 14, textWidth)) {
    canvas.text(part, textLeft, y, 14, bold, INK);
    y += 14 * 1.25;
  }

  y += 2;

  for (const line of companyLines(company)) {
    for (const part of wrap(line, regular, 9, textWidth)) {
      canvas.text(part, textLeft, y, 9, regular, TEXT_2);
      y += 9 * 1.35;
    }
  }

  const blockBottom = Math.max(top + logoHeight, y);
  const ruleTop = blockBottom + 9;

  canvas.page.drawRectangle({
    x: MARGIN,
    y: canvas.pageHeight - ruleTop - 1,
    width: canvas.contentWidth,
    height: 1,
    color: RED,
  });

  return ruleTop + 15;
}

/** Table font sizes tried from largest to smallest until the columns fit. */
const TABLE_SIZES = [8.5, 8, 7.5, 7, 6.5];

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

function alignOf(column: ReportColumn): 'left' | 'right' | 'center' {
  if (column.type === 'money' || column.type === 'number') {
    return 'right';
  }

  return column.align;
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

  try {
    canvas.logo = await document.embedPng(logoPngBytes());
  } catch {
    canvas.logo = null;
  }

  const signatureImage = await embedSignature(document, result.signatureImage);

  const { regular, bold } = canvas.fonts;
  const contentWidth = canvas.contentWidth;
  const left = MARGIN;
  const right = MARGIN + contentWidth;

  const cellText = (
    column: ReportColumn,
    row: Record<string, CellValue>,
  ): string => {
    const value = row[column.key];

    // The "Total" label can sit in a number column when the first column is a serial number.
    if (value === '' || (typeof value === 'string' && value === 'Total')) {
      return value;
    }

    return formatCellText(column, value ?? null, MONEY_PREFIX);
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

  canvas.newPage();

  let top = MARGIN;

  top = drawLetterhead(canvas, company, top);

  // Title row with status tag. The title wraps so it never touches the tag.
  const tagText = result.official ? 'OFFICIAL' : 'NOT OFFICIAL';
  const tagWidth = widthOf(tagText, bold, 8) + 14;
  const titleLines = wrap(title, bold, 12, contentWidth - tagWidth - 14);

  canvas.box(right - tagWidth, top, tagWidth, 17, rgb(0.467, 0.467, 0.467));
  canvas.text(tagText, right - tagWidth + 7, top + 4.5, 8, bold, TEXT_2);

  titleLines.forEach((line, index) => {
    canvas.text(line, left, top + 2 + index * 12 * 1.25, 12, bold, INK);
  });

  top += Math.max(17, titleLines.length * 12 * 1.25 + 2) + 9;

  // Period + generated line
  const generated = `Generated ${formatGeneratedAt(result.generatedAt)}`;
  const generatedWidth = widthOf(generated, regular, 8.5);
  const periodLines = wrap(
    result.period.label,
    regular,
    8.5,
    contentWidth - generatedWidth - 16,
  );

  periodLines.forEach((line, index) => {
    canvas.text(line, left, top + index * 8.5 * LINE, 8.5, regular, MUTED);
  });
  canvas.textRight(generated, right, top, 8.5, regular, MUTED);
  top += periodLines.length * 8.5 * LINE + 6;
  canvas.hLine(left, right, top, 0.5, RULE);
  top += 12;

  // Subject box: values wrap in full, rows grow to fit.
  const subject = subjectEntries(result);

  if (subject.length > 0) {
    const columns = 3;
    const gap = 14;
    const cellWidth = (contentWidth - 20 - gap * (columns - 1)) / columns;
    const labelHeight = 8.5 * LINE + 2;
    const rows: Array<
      Array<{ label: string; lines: string[] }>
    > = [];

    subject.forEach(([label, value], index) => {
      const rowIndex = Math.floor(index / columns);

      rows[rowIndex] ??= [];
      rows[rowIndex]?.push({
        label,
        lines: wrap(value, bold, 9, cellWidth),
      });
    });

    const rowHeights = rows.map(
      (row) =>
        labelHeight +
        Math.max(...row.map((entry) => entry.lines.length)) * 9 * LINE,
    );
    const boxHeight =
      rowHeights.reduce((a, b) => a + b, 0) +
      (rows.length - 1) * 8 +
      20;

    canvas.box(left, top, contentWidth, boxHeight);

    let y = top + 10;

    rows.forEach((row, rowIndex) => {
      row.forEach((entry, column) => {
        const x = left + 10 + column * (cellWidth + gap);

        canvas.text(entry.label, x, y, 8.5, regular, LABEL);
        entry.lines.forEach((line, lineIndex) => {
          canvas.text(line, x, y + labelHeight + lineIndex * 9 * LINE, 9, bold, INK);
        });
      });

      y += (rowHeights[rowIndex] ?? 0) + 8;
    });

    top += boxHeight + 12;
  }

  // Filters
  const filters = visibleFilters(result);

  if (filters.length > 0) {
    const label = 'Filters:';
    const labelWidth = widthOf(label, bold, 8.5) + 4;
    const lines = wrap(
      filters.map(([key, value]) => `${key}: ${value}`).join('  |  '),
      regular,
      8.5,
      contentWidth - labelWidth,
    );

    canvas.text(label, left, top, 8.5, bold, MUTED);

    lines.forEach((line, index) => {
      canvas.text(
        line,
        left + labelWidth,
        top + index * 8.5 * LINE,
        8.5,
        regular,
        MUTED,
      );
    });

    top += lines.length * 8.5 * LINE + 8;
  }

  top += 4;

  // ---- Table ----
  let headerHeight = 0;

  const cellLines = (
    column: ReportColumn,
    index: number,
    value: string,
    face: FontFace,
  ): string[] =>
    nowrapColumn(column)
      ? [safe(value)]
      : wrap(value, face, tableSize, (widths[index] ?? 0) - CELL_PAD_X * 2);

  const drawCells = (
    lines: string[][],
    face: FontFace,
    color: typeof INK,
  ): void => {
    let x = left;

    result.columns.forEach((column, index) => {
      const width = widths[index] ?? 0;
      const align = alignOf(column);

      (lines[index] ?? []).forEach((line, lineIndex) => {
        const lineTop = top + CELL_PAD_Y + lineIndex * lineHeight;

        if (align === 'right') {
          canvas.textRight(line, x + width - CELL_PAD_X, lineTop, tableSize, face, color);
        } else if (align === 'center') {
          canvas.text(
            line,
            x + (width - widthOf(line, face, tableSize)) / 2,
            lineTop,
            tableSize,
            face,
            color,
          );
        } else {
          canvas.text(line, x + CELL_PAD_X, lineTop, tableSize, face, color);
        }
      });

      x += width;
    });
  };

  const heightOf = (lines: string[][]): number =>
    Math.max(1, ...lines.map((entry) => entry.length)) * lineHeight +
    CELL_PAD_Y * 2;

  const drawHeader = (): void => {
    const lines = result.columns.map((column, index) =>
      wrap(
        columnLabel(column),
        bold,
        tableSize,
        (widths[index] ?? 0) - CELL_PAD_X * 2,
      ),
    );
    const height = heightOf(lines);

    canvas.hLine(left, right, top, 0.5, rgb(0.533, 0.533, 0.533));
    drawCells(lines, bold, TEXT_2);
    canvas.hLine(left, right, top + height, 0.75, RULE_HEAD);

    headerHeight = height;
    top += height;
  };

  const breakPage = (): void => {
    canvas.newPage();
    top = MARGIN;
    drawHeader();
  };

  const rowLines = (
    row: Record<string, CellValue>,
    face: FontFace,
  ): string[][] =>
    result.columns.map((column, index) =>
      cellLines(column, index, cellText(column, row), face),
    );

  const drawRow = (
    lines: string[][],
    face: FontFace,
    strong: boolean,
  ): void => {
    const height = heightOf(lines);

    drawCells(lines, face, INK);

    if (strong) {
      canvas.hLine(left, right, top, 1, RULE_TOTAL);
      canvas.hLine(left, right, top + height, 1, RULE_TOTAL);
    } else {
      canvas.hLine(left, right, top + height, 0.5, RULE_SOFT);
    }

    top += height;
  };

  /**
   * Draws a row. A row that does not fit moves to the next page; a row that
   * is taller than a whole page is split between pages line by line.
   */
  const placeRow = (
    lines: string[][],
    face: FontFace,
    strong: boolean,
  ): void => {
    let remaining = lines;

    for (let guard = 0; guard < 200; guard += 1) {
      const available = canvas.bottomLimit - top;
      const freshPage =
        canvas.bottomLimit - MARGIN - headerHeight;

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

      drawRow(
        remaining.map((entry) => entry.slice(0, fit)),
        face,
        false,
      );

      remaining = remaining.map((entry) => entry.slice(fit));

      if (remaining.every((entry) => entry.length === 0)) {
        return;
      }

      breakPage();
    }
  };

  // The header needs room for at least one row.
  if (top + 70 > canvas.bottomLimit) {
    canvas.newPage();
    top = MARGIN;
  }

  drawHeader();

  if (result.rows.length === 0) {
    const message = 'No records for this period.';

    canvas.text(
      message,
      left + (contentWidth - widthOf(message, regular, 9)) / 2,
      top + 14,
      9,
      regular,
      LABEL,
    );
    canvas.hLine(left, right, top + 38, 0.5, RULE_SOFT);
    top += 38;
  }

  for (const row of result.rows) {
    placeRow(rowLines(row, regular), regular, false);
  }

  if (showTotals) {
    placeRow(rowLines(totalsRow, bold), bold, true);
  }

  // ---- Summary and pending boxes ----
  const drawSummaryBox = (
    heading: string,
    entries: Array<[string, number]>,
    dashed: boolean,
  ): void => {
    const labelWidth = contentWidth * 0.62 - 20;
    const prepared = entries.map(([key, value]) => ({
      lines: wrap(summaryLabel(key), regular, 9, labelWidth),
      value: formatSummaryValue(key, value, MONEY_PREFIX),
    }));
    const headingLines = wrap(heading, bold, 9, contentWidth - 20);
    const headingHeight = headingLines.length * 9 * LINE + 8;
    const rowHeights = prepared.map(
      (entry) => entry.lines.length * 9 * LINE + 8,
    );
    const boxHeight =
      12 + headingHeight + rowHeights.reduce((a, b) => a + b, 0) + 4;

    if (top + 16 + boxHeight > canvas.bottomLimit) {
      canvas.newPage();
      top = MARGIN;
    } else {
      top += 16;
    }

    canvas.box(left, top, contentWidth, boxHeight, RULE, dashed);

    headingLines.forEach((line, index) => {
      canvas.text(line, left + 10, top + 10 + index * 9 * LINE, 9, bold, TEXT_2);
    });

    let y = top + 10 + headingHeight;

    prepared.forEach((entry, index) => {
      entry.lines.forEach((line, lineIndex) => {
        canvas.text(line, left + 10, y + 3 + lineIndex * 9 * LINE, 9, regular, INK);
      });
      canvas.textRight(entry.value, right - 10, y + 3, 9, bold, INK);

      if (index < prepared.length - 1) {
        canvas.hLine(
          left + 10,
          right - 10,
          y + (rowHeights[index] ?? 0) - 1,
          0.5,
          rgb(0.867, 0.867, 0.867),
        );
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
    drawSummaryBox(
      'Pending (not included in totals)',
      Object.entries(result.pending),
      true,
    );
  }

  // ---- Notes ----
  if (result.notes.length > 0) {
    top += 14;

    for (const note of result.notes) {
      const lines = wrap(note, regular, 8.5, contentWidth - 16);

      lines.forEach((line, index) => {
        if (top + 8.5 * LINE > canvas.bottomLimit) {
          canvas.newPage();
          top = MARGIN;
        }

        if (index === 0) {
          canvas.text('-', left + 4, top, 8.5, regular, MUTED);
        }

        canvas.text(line, left + 16, top, 8.5, regular, MUTED);
        top += 8.5 * LINE;
      });

      top += 4;
    }
  }

  // ---- Signature, bank details, note and e-mail (as on the invoice) ----
  const signCompany = (company?.name.trim() || 'MORAYA LAND SURVEYORS').toUpperCase();
  const signWidth = 190;
  const signHeight = 52;
  const bankLines = bankDetailLines(result.bank);
  const noteLines = result.contactNote?.trim()
    ? wrap(result.contactNote.trim(), regular, 8, contentWidth)
    : [];
  const footerMail = footerEmail(result.contactNote, company?.email);
  const emailLine = footerMail ? `Email Id-     ${footerMail}` : '';
  const endHeight =
    26 +
    (signHeight + 32) +
    (bankLines.length > 0 ? 24 + bankLines.length * 8 * LINE : 0) +
    (noteLines.length + (emailLine ? 1 : 0)) * 8 * LINE +
    10;

  if (top + endHeight > canvas.bottomLimit) {
    canvas.newPage();
    top = MARGIN;
  } else {
    top += 18;
  }

  const signRight = right;
  const signLeft = right - signWidth;
  const signNameWidth = widthOf(signCompany, bold, 8.5);

  canvas.text(signCompany, signLeft + (signWidth - signNameWidth) / 2, top, 8.5, bold, TEXT_2);

  const lineTop = top + 14 + signHeight;

  if (signatureImage) {
    const scale = Math.min(
      (signWidth - 20) / signatureImage.width,
      signHeight / signatureImage.height,
      1,
    );
    const imageWidth = signatureImage.width * scale;
    const imageHeight = signatureImage.height * scale;

    canvas.page.drawImage(signatureImage, {
      x: signLeft + (signWidth - imageWidth) / 2,
      y: canvas.pageHeight - lineTop + 2,
      width: imageWidth,
      height: imageHeight,
    });
  }

  canvas.hLine(signLeft, signRight, lineTop, 0.6, LABEL);
  top = lineTop + 24;

  if (bankLines.length > 0) {
    canvas.hLine(left, right, top, 0.6, RULE);
    top += 10;
    canvas.text('BANK DETAILS', left, top, 9, bold, TEXT_2);
    top += 9 * LINE + 4;

    for (const line of bankLines) {
      for (const part of wrap(line, regular, 8, contentWidth)) {
        canvas.text(part, left, top, 8, regular, INK);
        top += 8 * LINE;
      }
    }

    top += 8;
  }

  for (const line of noteLines) {
    canvas.text(line, left, top, 8, regular, MUTED);
    top += 8 * LINE;
  }

  if (emailLine) {
    const emailWidth = widthOf(emailLine, bold, 8);

    canvas.text(emailLine, left + (contentWidth - emailWidth) / 2, top, 8, bold, MUTED);
    top += 8 * LINE;
  }

  // ---- Running footer on every page ----
  canvas.pages.forEach((page, index) => {
    canvas.page = page;

    const footerTop = canvas.pageHeight - MARGIN - 14;

    canvas.hLine(left, right, footerTop - 6, 0.5, rgb(0.733, 0.733, 0.733));
    canvas.text(generated, left, footerTop, 8, regular, LABEL);
    canvas.textRight(
      `Page ${index + 1} of ${canvas.pages.length}`,
      right,
      footerTop,
      8,
      regular,
      LABEL,
    );
  });

  return document.save();
}
