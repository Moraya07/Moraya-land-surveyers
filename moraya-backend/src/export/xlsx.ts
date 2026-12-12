import { zipSync } from 'fflate';

import type {
  ReportColumn,
  ReportResult,
} from '../reports/core';

import { imageSize } from './imageSize';
import { LOGO_HEIGHT, LOGO_WIDTH, logoPngBytes } from './logo';
import {
  bankDetailLines,
  columnLabel,
  companyLines,
  footerEmail,
  formatCellText,
  formatGeneratedAt,
  hasTotalsRow,
  isIsoDate,
  isMoneyKey,
  reportTitle,
  statusLabel,
  subjectEntries,
  summaryEntries,
  summaryLabel,
  visibleFilters,
  type CellValue,
} from './reportFormat';

/**
 * Report workbook. Same structure as the on-screen report and the PDF:
 * logo + letterhead, red rule, title and status tag, period line, subject,
 * filters, bordered table with totals, summary / pending blocks and notes.
 * Page setup is A4 (landscape above 6 columns), fit to one page wide, with
 * the table header repeated on every printed page.
 */

/* ---- Style ids (index into cellXfs in buildStylesXml) ---- */
const S = {
  normal: 0,
  company: 1,
  line: 2,
  rule: 3,
  title: 4,
  tag: 5,
  muted: 6,
  label: 7,
  value: 8,
  head: 9,
  headRight: 10,
  headCenter: 11,
  cell: 12,
  cellRight: 13,
  cellCenter: 14,
  cellMoney: 15,
  cellNumber: 16,
  cellDate: 17,
  total: 18,
  totalRight: 19,
  totalMoney: 20,
  totalNumber: 21,
  boxTitle: 22,
  boxLabel: 23,
  boxValue: 24,
  boxMoney: 25,
  note: 26,
  empty: 27,
  subjectLabel: 28,
  subjectValue: 29,
  mutedRight: 30,
  emailLine: 31,
} as const;

type Kind = 'number' | 'money' | 'date';

interface Cell {
  col: number;
  value: string | number | null;
  style: number;
  kind?: Kind;
}

interface Row {
  cells: Cell[];
  height?: number;
}

interface Merge {
  from: string;
  to: string;
}

const LOGO_ROW_HEIGHT = 15;
const LOGO_ROWS = 4;

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    // Strip characters XML 1.0 does not allow.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

function columnName(index: number): string {
  let value = index + 1;
  let result = '';

  while (value > 0) {
    const remainder = (value - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }

  return result;
}

function safeSheetName(value: string): string {
  const cleaned = value
    .replace(/[[\]:*?/\\]/g, ' ')
    .trim()
    .slice(0, 31);

  return cleaned || 'Report';
}

/** Excel serial number for an ISO date (1900 date system). */
function excelSerial(iso: string): number | null {
  const [year, month, day] = iso.split('-').map(Number) as [
    number,
    number,
    number,
  ];
  const utc = Date.UTC(year, month - 1, day);

  if (Number.isNaN(utc)) {
    return null;
  }

  return Math.round(utc / 86_400_000) + 25_569;
}

function cellFor(
  column: ReportColumn,
  col: number,
  value: CellValue,
  total: boolean,
): Cell {
  const align =
    column.type === 'money' || column.type === 'number'
      ? 'right'
      : column.align;

  if (value === null || value === undefined || value === '') {
    return {
      col,
      value: null,
      style: total ? S.total : S.cell,
    };
  }

  if (column.type === 'money' && typeof value === 'number') {
    return {
      col,
      value: value / 100,
      kind: 'money',
      style: total ? S.totalMoney : S.cellMoney,
    };
  }

  if (column.type === 'number' && typeof value === 'number') {
    return {
      col,
      value,
      kind: 'number',
      style: total ? S.totalNumber : S.cellNumber,
    };
  }

  if (column.type === 'date' && isIsoDate(value)) {
    const serial = excelSerial(value);

    if (serial !== null && !total) {
      return { col, value: serial, kind: 'date', style: S.cellDate };
    }
  }

  const text =
    column.type === 'status'
      ? statusLabel(String(value))
      : String(value);

  if (total) {
    return {
      col,
      value: text,
      style: align === 'right' ? S.totalRight : S.total,
    };
  }

  return {
    col,
    value: text,
    style:
      align === 'right'
        ? S.cellRight
        : align === 'center'
          ? S.cellCenter
          : S.cell,
  };
}

function cellXml(cell: Cell, rowNumber: number): string {
  const reference = `${columnName(cell.col)}${rowNumber}`;

  if (cell.value === null || cell.value === undefined) {
    return `<c r="${reference}" s="${cell.style}"/>`;
  }

  if (
    typeof cell.value === 'number' &&
    Number.isFinite(cell.value)
  ) {
    return `<c r="${reference}" s="${cell.style}"><v>${cell.value}</v></c>`;
  }

  return (
    `<c r="${reference}" s="${cell.style}" t="inlineStr">` +
    `<is><t xml:space="preserve">${xmlEscape(String(cell.value))}</t></is>` +
    '</c>'
  );
}

function estimateWidths(
  result: ReportResult,
  totalsRow: Record<string, CellValue> | null,
): number[] {
  return result.columns.map((column) => {
    let maximum = columnLabel(column).length + 2;

    const consider = (value: CellValue): void => {
      const text = formatCellText(column, value);

      // Wrap-friendly: measure the longest line a cell may need.
      maximum = Math.max(maximum, Math.min(text.length, 48));
    };

    for (const row of result.rows) {
      consider(row[column.key] ?? null);
    }

    if (totalsRow) {
      consider(totalsRow[column.key] ?? null);
    }

    if (column.type === 'money') {
      maximum = Math.max(maximum, 14);
    }

    if (column.type === 'date') {
      maximum = Math.max(maximum, 13);
    }

    return Math.min(52, Math.max(11, maximum + 3));
  });
}

interface SignaturePlacement {
  /** Zero-based column and row of the cell the picture is anchored to. */
  col: number;
  row: number;
  widthPx: number;
  heightPx: number;
  type: 'png' | 'jpeg';
  bytes: Uint8Array;
}

interface Sheet {
  xml: string;
  headerRow: number;
  lastRow: number;
  columnCount: number;
  signature: SignaturePlacement | null;
}

const SIGNATURE_ROWS = 4;
const SIGNATURE_ROW_HEIGHT = 15;

function buildSheet(result: ReportResult): Sheet {
  const columns = result.columns;
  const columnCount = Math.max(columns.length, 4);
  const rows = new Map<number, Row>();
  const merges: Merge[] = [];
  let current = 1;

  const put = (rowNumber: number, row: Row): void => {
    rows.set(rowNumber, row);
  };

  const mergeAcross = (
    rowNumber: number,
    from: number,
    to: number,
  ): void => {
    if (to > from) {
      merges.push({
        from: `${columnName(from)}${rowNumber}`,
        to: `${columnName(to)}${rowNumber}`,
      });
    }
  };

  // Letterhead. Logo sits in A1:A4; text starts in column B so the
  // picture never covers a table column.
  const last = columnCount - 1;
  const lines = companyLines(result.company);
  const name = (
    result.company?.name.trim() || 'MORAYA LAND SURVEYORS'
  ).toUpperCase();

  const letterheadRows = Math.max(LOGO_ROWS, lines.length + 1);

  for (let index = 0; index < letterheadRows; index += 1) {
    const rowNumber = current + index;
    const cells: Cell[] = [];

    if (index === 0) {
      cells.push({ col: 1, value: name, style: S.company });
    } else if (lines[index - 1] !== undefined) {
      cells.push({ col: 1, value: lines[index - 1] ?? '', style: S.line });
    }

    put(rowNumber, {
      cells,
      height: index === 0 ? 24 : LOGO_ROW_HEIGHT,
    });

    if (cells.length > 0) {
      mergeAcross(rowNumber, 1, last);
    }
  }

  current += letterheadRows;

  // Red rule
  const ruleCells: Cell[] = [];

  for (let col = 0; col <= last; col += 1) {
    ruleCells.push({ col, value: null, style: S.rule });
  }

  put(current, { cells: ruleCells, height: 4 });
  current += 1;

  put(current, { cells: [], height: 8 });
  current += 1;

  // Title + status tag
  const tagText = result.official ? 'OFFICIAL' : 'NOT OFFICIAL';
  const tagCol = Math.max(last, 1);

  put(current, {
    cells: [
      { col: 0, value: reportTitle(result), style: S.title },
      { col: tagCol, value: tagText, style: S.tag },
    ],
    height: 24,
  });

  if (tagCol - 1 > 0) {
    mergeAcross(current, 0, tagCol - 1);
  }

  current += 1;

  // Period + generated
  const generatedStart = Math.max(1, last - 2);

  put(current, {
    cells: [
      { col: 0, value: result.period.label, style: S.muted },
      {
        col: generatedStart,
        value: `Generated ${formatGeneratedAt(result.generatedAt)}`,
        style: S.mutedRight,
      },
    ],
  });

  mergeAcross(current, 0, generatedStart - 1);
  mergeAcross(current, generatedStart, last);
  current += 1;

  // Subject
  const subject = subjectEntries(result);

  if (subject.length > 0) {
    put(current, { cells: [], height: 6 });
    current += 1;

    const perRow = Math.max(1, Math.min(3, columnCount));

    for (let start = 0; start < subject.length; start += perRow) {
      const slice = subject.slice(start, start + perRow);
      const labelCells: Cell[] = [];
      const valueCells: Cell[] = [];

      slice.forEach(([label, value], index) => {
        const col = index * Math.max(1, Math.floor(columnCount / perRow));

        labelCells.push({ col, value: label, style: S.subjectLabel });
        valueCells.push({ col, value, style: S.subjectValue });
      });

      put(current, { cells: labelCells });
      current += 1;
      put(current, { cells: valueCells });
      current += 1;
    }
  }

  // Filters
  const filters = visibleFilters(result);

  if (filters.length > 0) {
    put(current, { cells: [], height: 6 });
    current += 1;

    put(current, {
      cells: [
        {
          col: 0,
          value: `Filters: ${filters
            .map(([key, value]) => `${key}: ${value}`)
            .join('  |  ')}`,
          style: S.muted,
        },
      ],
    });
    mergeAcross(current, 0, last);
    current += 1;
  }

  put(current, { cells: [], height: 8 });
  current += 1;

  // Table header
  const headerRow = current;

  put(current, {
    cells: columns.map((column, col) => ({
      col,
      value: columnLabel(column),
      style:
        column.type === 'money' || column.type === 'number'
          ? S.headRight
          : column.align === 'right'
            ? S.headRight
            : column.align === 'center'
              ? S.headCenter
              : S.head,
    })),
    height: 22,
  });
  current += 1;

  if (result.rows.length === 0) {
    put(current, {
      cells: [
        {
          col: 0,
          value: 'No records for this period.',
          style: S.empty,
        },
      ],
      height: 30,
    });
    mergeAcross(current, 0, Math.max(columns.length - 1, 1));
    current += 1;
  }

  for (const row of result.rows) {
    put(current, {
      cells: columns.map((column, col) =>
        cellFor(column, col, row[column.key] ?? null, false),
      ),
    });
    current += 1;
  }

  let totalsRow: Record<string, CellValue> | null = null;

  if (hasTotalsRow(result)) {
    const values: Record<string, CellValue> = {};

    columns.forEach((column, index) => {
      const value = result.totals[column.key];

      values[column.key] =
        value !== undefined ? value : index === 0 ? 'Total' : null;
    });

    totalsRow = values;

    put(current, {
      cells: columns.map((column, col) =>
        cellFor(column, col, values[column.key] ?? null, true),
      ),
      height: 20,
    });
    current += 1;
  }

  // Summary and pending
  const block = (
    heading: string,
    entries: Array<[string, number]>,
  ): void => {
    put(current, { cells: [], height: 10 });
    current += 1;

    const labelSpan = Math.max(1, Math.min(2, columnCount - 1));

    put(current, {
      cells: [{ col: 0, value: heading, style: S.boxTitle }],
      height: 20,
    });
    mergeAcross(current, 0, labelSpan);
    current += 1;

    for (const [key, value] of entries) {
      const money = isMoneyKey(key);

      put(current, {
        cells: [
          { col: 0, value: summaryLabel(key), style: S.boxLabel },
          {
            col: labelSpan + 1,
            value: money ? value / 100 : value,
            kind: money ? 'money' : 'number',
            style: money ? S.boxMoney : S.boxValue,
          },
        ],
      });
      mergeAcross(current, 0, labelSpan);
      current += 1;
    }
  };

  const summary = summaryEntries(result);

  if (summary.length > 0) {
    block('Summary', summary);
  }

  if (result.pending && Object.keys(result.pending).length > 0) {
    block(
      'Pending (not included in totals)',
      Object.entries(result.pending),
    );
  }

  if (result.notes.length > 0) {
    put(current, { cells: [], height: 10 });
    current += 1;

    for (const note of result.notes) {
      put(current, {
        cells: [{ col: 0, value: `- ${note}`, style: S.note }],
        height: Math.max(
          15,
          Math.ceil(note.length / (columnCount * 14)) * 14 + 2,
        ),
      });
      mergeAcross(current, 0, last);
      current += 1;
    }
  }

  // ---- Signature, bank details, note and e-mail (as on the invoice) ----
  const signCol = Math.max(last - 1, 1);
  const companyName = (
    result.company?.name.trim() || 'MORAYA LAND SURVEYORS'
  ).toUpperCase();
  let signature: SignaturePlacement | null = null;

  put(current, { cells: [], height: 12 });
  current += 1;

  put(current, {
    cells: [{ col: signCol, value: companyName, style: S.value }],
  });
  mergeAcross(current, signCol, last);
  current += 1;

  const picture = result.signatureImage;
  const size = picture ? imageSize(picture.bytes) : null;

  if (picture && size) {
    const maxWidth = 170;
    const maxHeight = SIGNATURE_ROWS * SIGNATURE_ROW_HEIGHT * (96 / 72) - 6;
    const scale = Math.min(maxWidth / size.width, maxHeight / size.height, 1);

    signature = {
      col: signCol,
      row: current - 1,
      widthPx: Math.round(size.width * scale),
      heightPx: Math.round(size.height * scale),
      type: size.type,
      bytes: picture.bytes,
    };
  }

  for (let index = 0; index < SIGNATURE_ROWS; index += 1) {
    put(current, { cells: [], height: SIGNATURE_ROW_HEIGHT });
    current += 1;
  }

  const bankLines = bankDetailLines(result.bank);

  if (bankLines.length > 0) {
    put(current, { cells: [], height: 8 });
    current += 1;

    put(current, {
      cells: [{ col: 0, value: 'BANK DETAILS', style: S.boxTitle }],
    });
    mergeAcross(current, 0, last);
    current += 1;

    for (const line of bankLines) {
      put(current, { cells: [{ col: 0, value: line, style: S.line }] });
      mergeAcross(current, 0, last);
      current += 1;
    }
  }

  const noteText = result.contactNote?.trim() ?? '';
  const emailText = footerEmail(result.contactNote, result.company?.email);

  if (noteText || emailText) {
    put(current, { cells: [], height: 8 });
    current += 1;
  }

  if (noteText) {
    put(current, { cells: [{ col: 0, value: noteText, style: S.muted }] });
    mergeAcross(current, 0, last);
    current += 1;
  }

  if (emailText) {
    put(current, {
      cells: [{ col: 0, value: `Email Id-     ${emailText}`, style: S.emailLine }],
    });
    mergeAcross(current, 0, last);
    current += 1;
  }

  const lastRow = current - 1;
  const widths = estimateWidths(result, totalsRow);

  while (widths.length < columnCount) {
    widths.push(14);
  }

  // The first column must be wide enough for the logo (about 9 chars).
  widths[0] = Math.max(widths[0] ?? 0, 14);

  const colsXml = widths
    .map(
      (width, index) =>
        `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
    )
    .join('');

  const rowsXml = [...rows.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([rowNumber, row]) => {
      const attributes = row.height
        ? ` ht="${row.height}" customHeight="1"`
        : '';
      const cells = [...row.cells]
        .sort((a, b) => a.col - b.col)
        .map((cell) => cellXml(cell, rowNumber))
        .join('');

      return `<row r="${rowNumber}"${attributes}>${cells}</row>`;
    })
    .join('');

  const mergeXml =
    merges.length > 0
      ? `<mergeCells count="${merges.length}">${merges
          .map((merge) => `<mergeCell ref="${merge.from}:${merge.to}"/>`)
          .join('')}</mergeCells>`
      : '';

  const landscape = columns.length > 6;
  const dimension = `A1:${columnName(columnCount - 1)}${Math.max(lastRow, 1)}`;

  const xml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
    `<dimension ref="${dimension}"/>` +
    '<sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="15"/>' +
    `<cols>${colsXml}</cols>` +
    `<sheetData>${rowsXml}</sheetData>` +
    mergeXml +
    '<printOptions horizontalCentered="1"/>' +
    '<pageMargins left="0.55" right="0.55" top="0.55" bottom="0.75" header="0.3" footer="0.3"/>' +
    `<pageSetup paperSize="9" orientation="${landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/>` +
    '<headerFooter>' +
    `<oddFooter>${xmlEscape(
      `&L&8Generated ${formatGeneratedAt(result.generatedAt)}&R&8Page &P of &N`,
    )}</oddFooter>` +
    '</headerFooter>' +
    '<drawing r:id="rId1"/>' +
    '</worksheet>';

  return { xml, headerRow, lastRow, columnCount, signature };
}

function buildStylesXml(): string {
  const indian =
    '[>=10000000]"₹"##\\,##\\,##\\,##0.00;[>=100000]"₹"##\\,##\\,##0.00;"₹"##,##0.00';

  const fonts = [
    '<font><sz val="10"/><color rgb="FF111111"/><name val="Arial"/></font>', // 0 normal
    '<font><b/><sz val="14"/><color rgb="FF111111"/><name val="Arial"/></font>', // 1 company
    '<font><sz val="9"/><color rgb="FF222222"/><name val="Arial"/></font>', // 2 line
    '<font><b/><sz val="12"/><color rgb="FF111111"/><name val="Arial"/></font>', // 3 title
    '<font><b/><sz val="8"/><color rgb="FF222222"/><name val="Arial"/></font>', // 4 tag
    '<font><sz val="9"/><color rgb="FF444444"/><name val="Arial"/></font>', // 5 muted
    '<font><b/><sz val="9"/><color rgb="FF222222"/><name val="Arial"/></font>', // 6 head
    '<font><sz val="9"/><color rgb="FF111111"/><name val="Arial"/></font>', // 7 cell
    '<font><b/><sz val="9"/><color rgb="FF111111"/><name val="Arial"/></font>', // 8 bold cell
    '<font><sz val="9"/><color rgb="FF555555"/><name val="Arial"/></font>', // 9 label
  ].join('');

  const fills =
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF1F2F4"/><bgColor indexed="64"/></patternFill></fill>' + // 2 header
    '<fill><patternFill patternType="solid"><fgColor rgb="FFD71F26"/><bgColor indexed="64"/></patternFill></fill>'; // 3 red

  const line = (side: string, style: string, color: string): string =>
    `<${side} style="${style}"><color rgb="${color}"/></${side}>`;

  const borders = [
    '<border><left/><right/><top/><bottom/><diagonal/></border>', // 0 none
    `<border><left/><right/>${line('top', 'thin', 'FF888888')}${line('bottom', 'medium', 'FF666666')}<diagonal/></border>`, // 1 head
    `<border><left/><right/><top/>${line('bottom', 'thin', 'FFD0D0D0')}<diagonal/></border>`, // 2 row
    `<border><left/><right/>${line('top', 'medium', 'FF555555')}${line('bottom', 'medium', 'FF555555')}<diagonal/></border>`, // 3 total
    `<border>${line('left', 'thin', 'FF777777')}${line('right', 'thin', 'FF777777')}${line('top', 'thin', 'FF777777')}${line('bottom', 'thin', 'FF777777')}<diagonal/></border>`, // 4 tag box
    `<border><left/><right/><top/>${line('bottom', 'thin', 'FFDDDDDD')}<diagonal/></border>`, // 5 soft row
  ].join('');

  const xf = (
    numFmt: number,
    font: number,
    fill: number,
    border: number,
    align = '',
  ): string =>
    `<xf numFmtId="${numFmt}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0"` +
    `${numFmt ? ' applyNumberFormat="1"' : ''} applyFont="1"` +
    `${fill ? ' applyFill="1"' : ''}${border ? ' applyBorder="1"' : ''}` +
    `${align ? ` applyAlignment="1">${align}</xf>` : '/>'}`;

  const left = '<alignment horizontal="left" vertical="center" wrapText="1"/>';
  const leftTop = '<alignment horizontal="left" vertical="top" wrapText="1"/>';
  const right = '<alignment horizontal="right" vertical="top" wrapText="1" indent="1"/>';
  const rightMid = '<alignment horizontal="right" vertical="center"/>';
  const center = '<alignment horizontal="center" vertical="top" wrapText="1"/>';
  const centerMid = '<alignment horizontal="center" vertical="center"/>';
  const headLeft = '<alignment horizontal="left" vertical="center" wrapText="1"/>';
  const headRight = '<alignment horizontal="right" vertical="center" wrapText="1" indent="1"/>';
  const headCenter = '<alignment horizontal="center" vertical="center" wrapText="1"/>';

  const cellXfs = [
    xf(0, 0, 0, 0), // 0 normal
    xf(0, 1, 0, 0, '<alignment vertical="center"/>'), // 1 company
    xf(0, 2, 0, 0, '<alignment vertical="center"/>'), // 2 line
    xf(0, 0, 3, 0), // 3 red rule
    xf(0, 3, 0, 0, '<alignment horizontal="left" vertical="center"/>'), // 4 title
    xf(0, 4, 0, 4, centerMid), // 5 tag
    xf(0, 5, 0, 0, '<alignment horizontal="left" vertical="center"/>'), // 6 muted
    xf(0, 9, 0, 0), // 7 label
    xf(0, 8, 0, 0), // 8 value
    xf(0, 6, 2, 1, headLeft), // 9 head
    xf(0, 6, 2, 1, headRight), // 10 head right
    xf(0, 6, 2, 1, headCenter), // 11 head center
    xf(0, 7, 0, 2, leftTop), // 12 cell
    xf(0, 7, 0, 2, right), // 13 cell right
    xf(0, 7, 0, 2, center), // 14 cell center
    xf(164, 7, 0, 2, right), // 15 money
    xf(3, 7, 0, 2, right), // 16 number #,##0
    xf(165, 7, 0, 2, leftTop), // 17 date
    xf(0, 8, 0, 3, left), // 18 total
    xf(0, 8, 0, 3, headRight), // 19 total right
    xf(164, 8, 0, 3, headRight), // 20 total money
    xf(3, 8, 0, 3, headRight), // 21 total number
    xf(0, 8, 0, 0, '<alignment horizontal="left" vertical="center"/>'), // 22 box title
    xf(0, 7, 0, 5, '<alignment horizontal="left" vertical="center"/>'), // 23 box label
    xf(3, 8, 0, 5, rightMid), // 24 box value
    xf(164, 8, 0, 5, rightMid), // 25 box money
    xf(0, 5, 0, 0, leftTop), // 26 note
    xf(0, 5, 0, 0, '<alignment horizontal="center" vertical="center"/>'), // 27 empty
    xf(0, 9, 0, 0, '<alignment horizontal="left" vertical="bottom"/>'), // 28 subject label
    xf(0, 8, 0, 0, '<alignment horizontal="left" vertical="top"/>'), // 29 subject value
    xf(0, 5, 0, 0, '<alignment horizontal="right" vertical="center"/>'), // 30 muted right
    xf(0, 8, 0, 0, '<alignment horizontal="center" vertical="center"/>'), // 31 e-mail line
  ].join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="2">' +
    `<numFmt numFmtId="164" formatCode="${xmlEscape(indian)}"/>` +
    '<numFmt numFmtId="165" formatCode="dd\\ mmm\\ yyyy"/>' +
    '</numFmts>' +
    `<fonts count="10">${fonts}</fonts>` +
    `<fills count="4">${fills}</fills>` +
    `<borders count="6">${borders}</borders>` +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    `<cellXfs count="32">${cellXfs}</cellXfs>` +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>'
  );
}

function signatureAnchorXml(
  signature: SignaturePlacement | null,
  emu: number,
): string {
  if (!signature) {
    return '';
  }

  const cx = signature.widthPx * emu;
  const cy = signature.heightPx * emu;

  return (
    '<xdr:oneCellAnchor>' +
    `<xdr:from><xdr:col>${signature.col}</xdr:col><xdr:colOff>38100</xdr:colOff><xdr:row>${signature.row}</xdr:row><xdr:rowOff>19050</xdr:rowOff></xdr:from>` +
    `<xdr:ext cx="${cx}" cy="${cy}"/>` +
    '<xdr:pic>' +
    '<xdr:nvPicPr><xdr:cNvPr id="3" name="Signature" descr="Signature"/>' +
    '<xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>' +
    '<xdr:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>' +
    '<xdr:spPr><a:xfrm><a:off x="0" y="0"/>' +
    `<a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>' +
    '</xdr:pic><xdr:clientData/></xdr:oneCellAnchor>'
  );
}

function drawingXml(signature: SignaturePlacement | null): string {
  // Logo in A1, kept at its natural aspect ratio (height ~ 4 rows).
  const heightPt = 24 + (LOGO_ROWS - 1) * LOGO_ROW_HEIGHT;
  const heightPx = Math.round(heightPt * (96 / 72)) - 8;
  const widthPx = Math.round((heightPx * LOGO_WIDTH) / LOGO_HEIGHT);
  const emu = 9525;

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" ' +
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<xdr:oneCellAnchor>' +
    '<xdr:from><xdr:col>0</xdr:col><xdr:colOff>38100</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>38100</xdr:rowOff></xdr:from>' +
    `<xdr:ext cx="${widthPx * emu}" cy="${heightPx * emu}"/>` +
    '<xdr:pic>' +
    '<xdr:nvPicPr><xdr:cNvPr id="2" name="Moraya logo" descr="Moraya Land Surveyors logo"/>' +
    '<xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>' +
    '<xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>' +
    '<xdr:spPr><a:xfrm><a:off x="0" y="0"/>' +
    `<a:ext cx="${widthPx * emu}" cy="${heightPx * emu}"/></a:xfrm>` +
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>' +
    '</xdr:pic><xdr:clientData/></xdr:oneCellAnchor>' +
    signatureAnchorXml(signature, emu) +
    '</xdr:wsDr>'
  );
}

export function renderReportXlsx(
  result: ReportResult,
  company?: { name: string },
): Uint8Array {
  const withCompany: ReportResult =
    result.company || !company
      ? result
      : {
          ...result,
          company: {
            name: company.name,
            servicesLine: '',
            address: '',
            mobiles: [],
            pan: '',
            email: '',
            gstin: null,
          },
        };

  const sheetName = safeSheetName(reportTitle(withCompany));
  const sheet = buildSheet(withCompany);
  const encoder = new TextEncoder();

  const contentTypes =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Default Extension="png" ContentType="image/png"/>' +
    '<Default Extension="jpeg" ContentType="image/jpeg"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' +
    '</Types>';

  const rootRelationships =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  // Repeat the table header on every printed page.
  const printTitles =
    `<definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">` +
    `${xmlEscape(`'${sheetName.replace(/'/g, "''")}'`)}!$${sheet.headerRow}:$${sheet.headerRow}` +
    '</definedName></definedNames>';

  const workbook =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheets><sheet name="${xmlEscape(sheetName)}" sheetId="1" r:id="rId1"/></sheets>` +
    `${printTitles}</workbook>`;

  const workbookRelationships =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>';

  const sheetRelationships =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>' +
    '</Relationships>';

  const drawingRelationships =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/logo.png"/>' +
    (sheet.signature
      ? `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/signature.${sheet.signature.type}"/>`
      : '') +
    '</Relationships>';

  return zipSync({
    '[Content_Types].xml': encoder.encode(contentTypes),
    '_rels/.rels': encoder.encode(rootRelationships),
    'xl/workbook.xml': encoder.encode(workbook),
    'xl/_rels/workbook.xml.rels': encoder.encode(workbookRelationships),
    'xl/styles.xml': encoder.encode(buildStylesXml()),
    'xl/worksheets/sheet1.xml': encoder.encode(sheet.xml),
    'xl/worksheets/_rels/sheet1.xml.rels': encoder.encode(sheetRelationships),
    'xl/drawings/drawing1.xml': encoder.encode(drawingXml(sheet.signature)),
    'xl/drawings/_rels/drawing1.xml.rels': encoder.encode(drawingRelationships),
    'xl/media/logo.png': logoPngBytes(),
    ...(sheet.signature
      ? { [`xl/media/signature.${sheet.signature.type}`]: sheet.signature.bytes }
      : {}),
  });
}
