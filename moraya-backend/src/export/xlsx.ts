import { zipSync } from 'fflate';

import type { ReportColumn, ReportResult } from '../reports/core';

import { imageSize } from './imageSize';
import { LOGO_HEIGHT, LOGO_WIDTH, logoPngBytes } from './logo';
import {
  bankSheetLines,
  billStamp,
  columnLabel,
  formatCellText,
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
 * Report workbook. ONE layout for every report, taken from the "BILL 1" sheet
 * of INVOICE_MS_25.xlsx (see BILL_SPEC.md) and the same blocks, in the same
 * order, as the on-screen report template (frontend ReportDocument):
 *
 *   row 2-6   letterhead (name Times 22 bold pink, services line, address,
 *             mobile, PAN with thick rule)         <- B2:J2, B4:J4 ... merged
 *   row 11    title box (medium border)            <- B11:J11 merged
 *   row 12..  details box: Period / subject / filters, right side Date-dd-mm-yyyy
 *   table     centred header (medium top/bottom, thin verticals), body,
 *             boxed bold total row with =SUM() formulas
 *   boxes     Summary and Pending (not included in totals)
 *   notes, signature (company name, image), BANK DETAILS, footer (thick navy
 *   rule, bold navy note, bold italic centred "Email Id-").
 *
 * Fonts, colours, border weights, row heights and the page setup (A4, margins
 * 0.7 / 0.75, default column width 9) are the sheet's. The only things that
 * cannot be copied one to one: the number of columns (a report has its own
 * columns, the bill has B:J) and the column widths (the sheet leaves them at
 * the default; a report needs them to fit its data, and the block is never
 * narrower than the bill's B:J).
 */

type Edge = string | [style: string, rgb: string];

interface BorderSpec {
  left?: Edge;
  right?: Edge;
  top?: Edge;
  bottom?: Edge;
}

interface StyleSpec {
  font?: {
    name?: string;
    size?: number;
    bold?: boolean;
    italic?: boolean;
    color?: string;
  };
  border?: BorderSpec;
  numFmt?: string;
  h?: 'left' | 'center' | 'right';
  v?: 'top' | 'center' | 'bottom';
  wrap?: boolean;
  indent?: number;
}

const TIMES = 'Times New Roman';
const CALIBRI = 'Calibri';
const PINK = 'FFFF0066';
const BLUE = 'FF3366FF';
const NAVY_TEXT = 'FF002060';
const NAVY_RULE = 'FF203864';

/** Sheet width of the bill block B:J: 8 columns of 9 and one of 9.43. */
const BILL_BLOCK_WIDTH = 81.43;
const MIN_COLUMN_WIDTH = 12;
const MAX_COLUMN_WIDTH = 46;

const NUMBER_FORMATS: Record<string, number> = {
  General: 0,
  '0.00': 2,
  '#,##0': 3,
};

/* ---------------------------------------------------------------- styles */

class StyleBook {
  private readonly fonts: string[] = [];
  private readonly borders: string[] = [];
  private readonly customFormats: string[] = [];
  private readonly xfs: string[] = [];
  private readonly cache = new Map<string, number>();

  constructor() {
    // xf 0 is the sheet default: Calibri 11, no border (like the bill sheet).
    this.style({});
  }

  style(spec: StyleSpec): number {
    const key = JSON.stringify(spec);
    const known = this.cache.get(key);

    if (known !== undefined) {
      return known;
    }

    const font = this.indexOf(this.fonts, this.fontXml(spec.font));
    const border = this.indexOf(this.borders, this.borderXml(spec.border));
    const numFmtId = this.numFmtId(spec.numFmt ?? 'General');

    const alignment =
      spec.h || spec.v || spec.wrap || spec.indent
        ? '<alignment' +
          (spec.h ? ` horizontal="${spec.h}"` : '') +
          (spec.v ? ` vertical="${spec.v}"` : '') +
          (spec.wrap ? ' wrapText="1"' : '') +
          (spec.indent ? ` indent="${spec.indent}"` : '') +
          '/>'
        : '';

    const xf =
      `<xf numFmtId="${numFmtId}" fontId="${font}" fillId="0" borderId="${border}" xfId="0"` +
      (numFmtId ? ' applyNumberFormat="1"' : '') +
      ' applyFont="1"' +
      (border ? ' applyBorder="1"' : '') +
      (alignment ? ` applyAlignment="1">${alignment}</xf>` : '/>');

    this.xfs.push(xf);
    const index = this.xfs.length - 1;

    this.cache.set(key, index);

    return index;
  }

  private indexOf(list: string[], xml: string): number {
    const found = list.indexOf(xml);

    if (found >= 0) {
      return found;
    }

    list.push(xml);

    return list.length - 1;
  }

  private fontXml(font: StyleSpec['font']): string {
    const f = font ?? {};

    return (
      '<font>' +
      (f.bold ? '<b/>' : '') +
      (f.italic ? '<i/>' : '') +
      `<sz val="${f.size ?? 11}"/>` +
      (f.color ? `<color rgb="${f.color}"/>` : '') +
      `<name val="${f.name ?? CALIBRI}"/>` +
      '</font>'
    );
  }

  private borderXml(border: BorderSpec | undefined): string {
    const b = border ?? {};
    const side = (name: string, edge: Edge | undefined): string => {
      if (!edge) {
        return `<${name}/>`;
      }

      return typeof edge === 'string'
        ? `<${name} style="${edge}"><color auto="1"/></${name}>`
        : `<${name} style="${edge[0]}"><color rgb="${edge[1]}"/></${name}>`;
    };

    return (
      '<border>' +
      side('left', b.left) +
      side('right', b.right) +
      side('top', b.top) +
      side('bottom', b.bottom) +
      '<diagonal/></border>'
    );
  }

  private numFmtId(format: string): number {
    const builtIn = NUMBER_FORMATS[format];

    if (builtIn !== undefined) {
      return builtIn;
    }

    let index = this.customFormats.indexOf(format);

    if (index < 0) {
      this.customFormats.push(format);
      index = this.customFormats.length - 1;
    }

    return 164 + index;
  }

  xml(): string {
    const numFmts =
      this.customFormats.length > 0
        ? `<numFmts count="${this.customFormats.length}">` +
          this.customFormats
            .map(
              (format, index) =>
                `<numFmt numFmtId="${164 + index}" formatCode="${xmlEscape(format)}"/>`,
            )
            .join('') +
          '</numFmts>'
        : '';

    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      numFmts +
      `<fonts count="${this.fonts.length}">${this.fonts.join('')}</fonts>` +
      '<fills count="2"><fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill></fills>' +
      `<borders count="${this.borders.length}">${this.borders.join('')}</borders>` +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      `<cellXfs count="${this.xfs.length}">${this.xfs.join('')}</cellXfs>` +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>'
    );
  }
}

/* ----------------------------------------------------------------- cells */

interface Cell {
  value: string | number | null;
  style: number;
  /** Formula without the leading "="; `value` then holds its cached result. */
  formula?: string;
}

interface RowData {
  height?: number;
  cells: Map<number, Cell>;
}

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

class Grid {
  readonly rows = new Map<number, RowData>();
  readonly merges: string[] = [];

  row(rowNumber: number): RowData {
    let row = this.rows.get(rowNumber);

    if (!row) {
      row = { cells: new Map() };
      this.rows.set(rowNumber, row);
    }

    return row;
  }

  set(rowNumber: number, col: number, cell: Cell): void {
    this.row(rowNumber).cells.set(col, cell);
  }

  height(rowNumber: number, height: number): void {
    this.row(rowNumber).height = height;
  }

  merge(rowNumber: number, from: number, to: number): void {
    if (to > from) {
      this.merges.push(
        `${columnName(from)}${rowNumber}:${columnName(to)}${rowNumber}`,
      );
    }
  }

  xml(): string {
    return [...this.rows.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([rowNumber, row]) => {
        const attributes =
          row.height !== undefined
            ? ` ht="${row.height}" customHeight="1"`
            : '';
        const cells = [...row.cells.entries()]
          .sort((a, b) => a[0] - b[0])
          .map(([col, cell]) => cellXml(cell, `${columnName(col)}${rowNumber}`))
          .join('');

        return `<row r="${rowNumber}"${attributes}>${cells}</row>`;
      })
      .join('');
  }
}

function cellXml(cell: Cell, reference: string): string {
  if (cell.formula !== undefined) {
    const cached =
      typeof cell.value === 'number' && Number.isFinite(cell.value)
        ? `<v>${cell.value}</v>`
        : '';

    return `<c r="${reference}" s="${cell.style}"><f>${xmlEscape(cell.formula)}</f>${cached}</c>`;
  }

  if (cell.value === null || cell.value === undefined) {
    return `<c r="${reference}" s="${cell.style}"/>`;
  }

  if (typeof cell.value === 'number' && Number.isFinite(cell.value)) {
    return `<c r="${reference}" s="${cell.style}"><v>${cell.value}</v></c>`;
  }

  return (
    `<c r="${reference}" s="${cell.style}" t="inlineStr">` +
    `<is><t xml:space="preserve">${xmlEscape(String(cell.value))}</t></is>` +
    '</c>'
  );
}

/* ---------------------------------------------------------------- layout */

function isNumeric(column: ReportColumn): boolean {
  return (
    column.align === 'right' ||
    column.type === 'money' ||
    column.type === 'number'
  );
}

/**
 * Column plan of the block. The block is at least 4 columns wide (a table of
 * 1-3 columns lets its last column run over the spare ones). Right part of the
 * details box: H:J (3 columns) on the bill.
 */
function blockLayout(tableColumns: number): {
  columnCount: number;
  rightSpan: number;
  rightStart: number;
  valueEnd: number;
} {
  const columnCount = Math.max(tableColumns, 4);
  const rightSpan = columnCount >= 6 ? 3 : 2;
  const last = columnCount; // B = 1 ... so the last block column index

  return {
    columnCount,
    rightSpan,
    rightStart: last - rightSpan + 1,
    valueEnd: last - rightSpan,
  };
}

function columnWidths(
  result: ReportResult,
  columnCount: number,
  valueEnd: number,
): number[] {
  const widths = result.columns.map((column) => {
    let maximum = columnLabel(column).length;

    const consider = (value: CellValue): void => {
      if (value === null || value === undefined || value === '') {
        return;
      }

      const text =
        column.type === 'money' && typeof value === 'number'
          ? String(value / 100)
          : column.type === 'date'
            ? '00-00-0000'
            : formatCellText(column, value);

      maximum = Math.max(maximum, Math.min(text.length, MAX_COLUMN_WIDTH));
    };

    for (const row of result.rows) {
      consider(row[column.key] ?? null);
    }

    consider(result.totals[column.key] ?? null);

    return Math.min(
      MAX_COLUMN_WIDTH,
      Math.max(MIN_COLUMN_WIDTH, maximum + 3),
    );
  });

  while (widths.length < columnCount) {
    widths.push(14);
  }

  // The first column also holds the details labels (Period:, Employee code:).
  widths[0] = Math.max(widths[0] ?? 0, 16);

  // The block is never narrower than the bill's B:J: give the missing width
  // to the widest text column (the first one when there is none).
  const total = widths.reduce((sum, width) => sum + width, 0);

  if (total < BILL_BLOCK_WIDTH) {
    let target = result.columns.findIndex(
      (column) => column.type === 'text',
    );

    if (target < 0) {
      target = 0;
    }

    widths[target] = (widths[target] ?? 0) + (BILL_BLOCK_WIDTH - total);
  }

  // The values of the details box (Period, Employee, Site ...) must not be
  // cut: keep their area (C..valueEnd) at least 30 wide.
  const valueWidth = widths
    .slice(1, valueEnd)
    .reduce((sum, width) => sum + width, 0);

  if (valueWidth < 30) {
    widths[1] = (widths[1] ?? 0) + (30 - valueWidth);
  }

  return widths.map((width) => Math.round(width * 100) / 100);
}

/** Row height for a table row: 16.5 (one line, as on the sheet) or 15.75 per wrapped line. */
function dataRowHeight(
  columns: ReportColumn[],
  data: Record<string, string | number | null>,
  widths: number[],
): number {
  let lines = 1;

  columns.forEach((column, index) => {
    const value = data[column.key];

    if (
      typeof value !== 'string' ||
      column.type === 'date' ||
      column.type === 'money' ||
      column.type === 'number'
    ) {
      return;
    }

    const text = column.type === 'status' ? statusLabel(value) : value;

    // Calibri 12 holds about 0.9 characters per width unit.
    lines = Math.max(
      lines,
      linesFor(text, Math.floor((widths[index] ?? MIN_COLUMN_WIDTH) * 0.9)),
    );
  });

  return lines === 1 ? 16.5 : lines * 15.75 + 0.75;
}

function linesFor(text: string, width: number): number {
  return Math.max(1, Math.ceil(text.length / Math.max(8, width)));
}

interface ImageRef {
  /** Part name inside the zip, e.g. xl/media/signature.png. */
  path: string;
  extension: 'png' | 'jpeg';
  bytes: Uint8Array;
  /** drawing xml anchor */
  anchor: string;
  name: string;
}

interface BuiltSheet {
  xml: string;
  headerRow: number;
  lastRow: number;
  lastCol: number;
  images: ImageRef[];
}

const EMU = 9525;

function oneCellAnchor(
  id: number,
  name: string,
  rId: string,
  col: number,
  colOff: number,
  row: number,
  rowOff: number,
  widthPx: number,
  heightPx: number,
): string {
  const cx = Math.round(widthPx * EMU);
  const cy = Math.round(heightPx * EMU);

  return (
    '<xdr:oneCellAnchor>' +
    `<xdr:from><xdr:col>${col}</xdr:col><xdr:colOff>${colOff}</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>${rowOff}</xdr:rowOff></xdr:from>` +
    `<xdr:ext cx="${cx}" cy="${cy}"/>` +
    '<xdr:pic>' +
    `<xdr:nvPicPr><xdr:cNvPr id="${id}" name="${xmlEscape(name)}"/>` +
    '<xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>' +
    `<xdr:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
    `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>' +
    '</xdr:pic><xdr:clientData/></xdr:oneCellAnchor>'
  );
}

function buildSheet(
  result: ReportResult,
  book: StyleBook,
): BuiltSheet {
  const grid = new Grid();
  const columns = result.columns;
  const { columnCount, rightStart, valueEnd } = blockLayout(columns.length);
  const widths = columnWidths(result, columnCount, valueEnd);

  // Column A is the empty margin (as on the bill); the block is B..lastCol.
  const FIRST = 1;
  const LAST = columnCount;
  const blockWidth = widths.reduce((sum, width) => sum + width, 0);
  const images: ImageRef[] = [];

  const company = result.company;
  const companyName = (company?.name.trim() || 'MORAYA LAND SURVEYORS').toUpperCase();

  /** Style for one cell of a merged / bordered range. */
  const put = (
    row: number,
    col: number,
    value: string | number | null,
    spec: StyleSpec,
    formula?: string,
  ): void => {
    grid.set(row, col, {
      value,
      style: book.style(spec),
      ...(formula !== undefined ? { formula } : {}),
    });
  };

  const box = (
    col: number,
    from: number,
    to: number,
    top: boolean,
    bottom: boolean,
    edge: Edge = 'medium',
  ): BorderSpec => ({
    ...(col === from ? { left: edge } : {}),
    ...(col === to ? { right: edge } : {}),
    ...(top ? { top: edge } : {}),
    ...(bottom ? { bottom: edge } : {}),
  });

  let row = 1;

  /* ---- Letterhead (bill rows 2-6) ---- */
  row = 2;

  const nameFont = { name: TIMES, size: 22, bold: true, color: PINK };

  for (let col = FIRST; col <= LAST; col += 1) {
    put(
      row,
      col,
      col === FIRST ? `     ${companyName} ` : null,
      { font: nameFont, h: 'center', v: 'center' },
    );
  }

  grid.merge(row, FIRST, LAST);
  grid.height(row, 39);

  row = 3;

  // B3 is not merged on the sheet: the text runs on over the empty cells,
  // which carry the same vertical centring.
  for (let col = FIRST; col <= LAST; col += 1) {
    put(row, col, col === FIRST ? company?.servicesLine.trim() || null : null, {
      font:
        col === FIRST
          ? { name: TIMES, size: 12, bold: true, color: 'FF000000' }
          : { name: CALIBRI, size: 11 },
      v: 'center',
    });
  }

  grid.height(row, 15.75);

  const addressFont = { name: TIMES, size: 12, color: BLUE };

  row = 4;

  const address = company?.address.trim() ?? '';

  for (let col = FIRST; col <= LAST; col += 1) {
    put(row, col, col === FIRST ? address || null : null, {
      font: addressFont,
      h: 'center',
      v: 'center',
      wrap: true,
    });
  }

  grid.merge(row, FIRST, LAST);
  grid.height(row, Math.max(31.5, linesFor(address, blockWidth * 0.95) * 15.75));

  row = 5;

  const mobiles = (company?.mobiles ?? []).filter((mobile) => mobile.trim());

  for (let col = FIRST; col <= LAST; col += 1) {
    put(
      row,
      col,
      col === FIRST && mobiles.length > 0
        ? `Mobile :- ${mobiles.join(' - ')}`
        : null,
      { font: addressFont, h: 'center', v: 'center' },
    );
  }

  grid.merge(row, FIRST, LAST);
  grid.height(row, 15.75);

  row = 6;

  for (let col = FIRST; col <= LAST; col += 1) {
    put(
      row,
      col,
      col === FIRST && company?.pan.trim()
        ? `PAN No. : ${company.pan.trim()}`
        : null,
      {
        font: addressFont,
        h: 'center',
        v: 'center',
        border: { bottom: 'thick' },
      },
    );
  }

  grid.merge(row, FIRST, LAST);
  grid.height(row, 17.25);

  // Rows 7-10 are empty on the sheet (15.75 high).
  for (row = 7; row <= 10; row += 1) {
    grid.height(row, 15.75);
  }

  /* ---- Title box (bill row 11) ---- */
  row = 11;

  for (let col = FIRST; col <= LAST; col += 1) {
    put(row, col, col === FIRST ? reportTitle(result).toUpperCase() : null, {
      font: { name: TIMES, size: 14, bold: true },
      h: 'center',
      border: box(col, FIRST, LAST, true, true),
    });
  }

  grid.merge(row, FIRST, LAST);
  grid.height(row, 19.5);
  row = 12;

  /* ---- Details box (bill rows 12-13) ---- */
  const stamp = billStamp(result.generatedAt);

  const detailLines: Array<[string, string]> = [
    ['Period', result.period.label],
    ...subjectEntries(result),
    ...visibleFilters(result),
  ];

  const rightLines = [
    {
      text: stamp.date ? `Date-${stamp.date}` : '',
      font: { name: TIMES, size: 12, bold: true },
    },
    { text: stamp.time, font: { name: TIMES, size: 11, bold: true } },
    {
      text: result.official ? 'OFFICIAL' : 'NOT OFFICIAL',
      font: { name: TIMES, size: 11, bold: true },
    },
  ];

  const detailRows = Math.max(detailLines.length, rightLines.length);

  for (let index = 0; index < detailRows; index += 1) {
    const first = index === 0;
    const lastRow = index === detailRows - 1;
    const line = detailLines[index];
    const right = rightLines[index];

    put(row, FIRST, line ? `${line[0]}:` : null, {
      font: { name: CALIBRI, size: 12, bold: true },
      border: box(FIRST, FIRST, LAST, first, lastRow),
    });

    for (let col = FIRST + 1; col <= valueEnd; col += 1) {
      put(row, col, col === FIRST + 1 && line ? line[1] : null, {
        font: { name: CALIBRI, size: 12, bold: true },
        border: box(col, FIRST, LAST, first, lastRow),
      });
    }

    grid.merge(row, FIRST + 1, valueEnd);

    for (let col = rightStart; col <= LAST; col += 1) {
      put(row, col, col === rightStart && right ? right.text || null : null, {
        font: right?.font ?? { name: TIMES, size: 11, bold: true },
        h: 'center',
        border: box(col, FIRST, LAST, first, lastRow),
      });
    }

    grid.merge(row, rightStart, LAST);
    grid.height(row, lastRow ? 16.5 : 15.75);
    row += 1;
  }

  /* ---- Table (bill rows 14-16) ---- */
  const headerRow = row;
  const headerFont = { name: CALIBRI, size: 12 };

  // A table with fewer columns than the block: its last column runs over the
  // spare ones (merged), so the frame always reaches the right edge.
  const putTable = (
    rowNumber: number,
    col: number,
    value: string | number | null,
    spec: StyleSpec,
    formula?: string,
  ): void => {
    const index = col - FIRST;

    if (index !== columns.length - 1 || col === LAST) {
      put(rowNumber, col, value, spec, formula);

      return;
    }

    const edges = spec.border ?? {};

    put(rowNumber, col, value, { ...spec, border: { ...edges, right: undefined } }, formula);

    for (let extra = col + 1; extra <= LAST; extra += 1) {
      put(rowNumber, extra, null, {
        ...spec,
        border: {
          top: edges.top,
          bottom: edges.bottom,
          ...(extra === LAST ? { right: edges.right } : {}),
        },
      });
    }

    grid.merge(rowNumber, col, LAST);
  };

  columns.forEach((column, index) => {
    const col = FIRST + index;
    const label = columnLabel(column);

    putTable(headerRow, col, label, {
      font: headerFont,
      h: 'center',
      v: 'center',
      wrap: true,
      border: {
        top: 'medium',
        bottom: 'medium',
        left: index === 0 ? 'medium' : 'thin',
        right: index === columns.length - 1 ? 'medium' : 'thin',
      },
    });
  });

  grid.height(
    headerRow,
    Math.max(
      16.5,
      Math.max(
        ...columns.map((column, index) =>
          linesFor(columnLabel(column), (widths[index] ?? 12) * 0.9),
        ),
      ) * 15.75 + 0.75,
    ),
  );
  row += 1;

  const totalsAvailable = hasTotalsRow(result);
  const firstData = row;

  const verticals = (index: number): BorderSpec => ({
    left: index === 0 ? 'medium' : 'thin',
    right: index === columns.length - 1 ? 'medium' : 'thin',
  });

  if (result.rows.length === 0) {
    for (let col = FIRST; col <= LAST; col += 1) {
      put(row, col, col === FIRST ? 'No records for this period.' : null, {
        font: headerFont,
        h: 'center',
        v: 'center',
        border: {
          ...(col === FIRST ? { left: 'medium' } : {}),
          ...(col === LAST ? { right: 'medium' } : {}),
          bottom: 'medium',
        },
      });
    }

    grid.merge(row, FIRST, LAST);
    grid.height(row, 30);
    row += 1;
  }

  result.rows.forEach((data, rowIndex) => {
    const lastData = rowIndex === result.rows.length - 1;

    columns.forEach((column, index) => {
      const value = data[column.key] ?? null;
      const edges: BorderSpec = {
        ...verticals(index),
        bottom: lastData ? 'medium' : 'thin',
      };

      writeValue(
        putTable,
        row,
        FIRST + index,
        column,
        value,
        edges,
        false,
      );
    });

    // Explicit height (wrapped text counted): the same in Excel and in
    // LibreOffice, so the pictures below stay where the sheet puts them.
    grid.height(row, dataRowHeight(columns, data, widths));
    row += 1;
  });

  const lastData = row - 1;

  if (totalsAvailable) {
    columns.forEach((column, index) => {
      const col = FIRST + index;
      const total = result.totals[column.key];
      const edges: BorderSpec = {
        ...verticals(index),
        top: 'medium',
        bottom: 'medium',
      };

      if (total === undefined) {
        putTable(row, col, index === 0 ? 'Total' : null, {
          font: { name: CALIBRI, size: 12, bold: true },
          h: isNumeric(column) ? 'right' : 'left',
          v: 'center',
          border: edges,
          ...(isNumeric(column) ? { indent: 1 } : {}),
        });

        return;
      }

      // Total = SUM of the rows, as a formula, whenever the figure the report
      // gives is exactly that sum. Other totals (for example a count of
      // distinct months) are written as the report's own number.
      const rowValues = result.rows.map((item) => item[column.key]);
      const summable =
        (column.type === 'money' || column.type === 'number') &&
        rowValues.length > 0 &&
        rowValues.every((value) => typeof value === 'number') &&
        (rowValues as number[]).reduce((sum, value) => sum + value, 0) ===
          total;

      const formula = summable
        ? `SUM(${columnName(col)}${firstData}:${columnName(col)}${lastData})`
        : undefined;

      writeValue(putTable, row, col, column, total, edges, true, formula);
    });

    grid.height(row, 18);
    row += 1;
  }

  /* ---- Summary and pending boxes ---- */
  const block = (
    heading: string,
    entries: Array<[string, number]>,
    edge: string,
  ): void => {
    row += 1;

    const labelEnd = Math.max(FIRST, LAST - 1);
    const total = entries.length + 1;

    for (let col = FIRST; col <= LAST; col += 1) {
      put(row, col, col === FIRST ? heading : null, {
        font: { name: CALIBRI, size: 12, bold: true },
        v: 'center',
        border: box(col, FIRST, LAST, true, false, edge),
      });
    }

    grid.merge(row, FIRST, LAST);
    grid.height(row, 18);
    row += 1;

    entries.forEach(([key, value], index) => {
      const lastLine = index + 2 === total;
      const money = isMoneyKey(key);

      for (let col = FIRST; col <= LAST; col += 1) {
        const border = box(col, FIRST, LAST, false, lastLine, edge);

        if (col === LAST) {
          put(
            row,
            col,
            money ? value / 100 : value,
            {
              font: { name: CALIBRI, size: 12, bold: true },
              h: 'right',
              v: 'center',
              indent: 1,
              border,
              numFmt: money
                ? value % 100 === 0
                  ? 'General'
                  : '0.00'
                : '#,##0',
            },
          );
        } else {
          put(row, col, col === FIRST ? summaryLabel(key) : null, {
            font: { name: CALIBRI, size: 12 },
            v: 'center',
            border,
          });
        }
      }

      grid.merge(row, FIRST, labelEnd);
      row += 1;
    });
  };

  const summary = summaryEntries(result);

  if (summary.length > 0) {
    block('Summary', summary, 'medium');
  }

  if (result.pending && Object.keys(result.pending).length > 0) {
    block(
      'Pending (not included in totals)',
      Object.entries(result.pending),
      'dashed',
    );
  }

  /* ---- Notes ---- */
  if (result.notes.length > 0) {
    row += 1;

    for (const note of result.notes) {
      const text = `- ${note}`;

      for (let col = FIRST; col <= LAST; col += 1) {
        put(row, col, col === FIRST ? text : null, {
          font: { name: CALIBRI, size: 11 },
          v: 'top',
          wrap: true,
        });
      }

      grid.merge(row, FIRST, LAST);
      grid.height(row, Math.max(15, linesFor(text, blockWidth * 1.05) * 15));
      row += 1;
    }
  }

  /* ---- Signature (bill rows 21-25): company name, image below ---- */
  row += 2;

  const signatureCol = Math.max(FIRST, LAST - 2);
  const signatureLabelRow = row;

  put(row, signatureCol, companyName, { font: { name: CALIBRI, size: 11 } });
  row += 1;

  const signature = result.signatureImage;
  const signatureSize = signature ? imageSize(signature.bytes) : null;

  if (signature && signatureSize) {
    // The bill's picture is 190 x 61 px: fit inside that, never enlarge.
    const scale = Math.min(
      1,
      190 / signatureSize.width,
      61 / signatureSize.height,
    );
    const extension = signatureSize.type;

    images.push({
      path: `xl/media/signature.${extension === 'jpeg' ? 'jpeg' : 'png'}`,
      extension,
      bytes: signature.bytes,
      name: 'Signature',
      anchor: oneCellAnchor(
        3,
        'Signature',
        'rId2',
        signatureCol,
        9525,
        // zero-based row index of the row below the label
        signatureLabelRow,
        38100,
        signatureSize.width * scale,
        signatureSize.height * scale,
      ),
    });
  }

  // Four empty rows keep room for the picture (rows 22-25 on the sheet).
  row += 4;

  /* ---- Bank details (bill rows 26-31) ---- */
  const bankLines = bankSheetLines(
    result.bank,
    Math.floor(blockWidth * 0.75),
  );

  for (const line of bankLines) {
    if (line.continuation) {
      put(row, FIRST + 1, `               ${line.text}`, {
        font: { name: CALIBRI, size: 11 },
      });
    } else {
      put(row, FIRST, line.text, {
        font: { name: TIMES, size: 11 },
        v: 'center',
      });
    }

    row += 1;
  }

  /* ---- Footer (bill rows 36-38): thick rule, note, e-mail ---- */
  row += 4;

  for (let col = FIRST; col <= LAST; col += 1) {
    put(row, col, null, { border: { bottom: ['thick', NAVY_RULE] } });
  }

  row += 1;

  const note = result.contactNote?.trim();

  if (note) {
    put(row, FIRST, note, {
      font: { name: TIMES, size: 11, bold: true, color: NAVY_TEXT },
      v: 'center',
    });
    row += 1;
  }

  const email = company?.email.trim();

  if (email) {
    // The sheet merges B38:I38 (one column short of the table width).
    const emailEnd = Math.max(FIRST, LAST - 1);

    for (let col = FIRST; col <= emailEnd; col += 1) {
      put(
        row,
        col,
        col === FIRST ? `          Email Id-     ${email}` : null,
        {
          font: {
            name: TIMES,
            size: 11,
            bold: true,
            italic: true,
            color: NAVY_TEXT,
          },
          h: 'center',
          v: 'center',
        },
      );
    }

    grid.merge(row, FIRST, emailEnd);
    row += 1;
  }

  const lastRow = row - 1;

  /* ---- Logo (image 1 of the sheet: B2, left of the name) ---- */
  const logoHeightPx = 480060 / EMU;
  const logoWidthPx = (logoHeightPx * LOGO_WIDTH) / LOGO_HEIGHT;

  images.unshift({
    path: 'xl/media/logo.png',
    extension: 'png',
    bytes: logoPngBytes(),
    name: 'Moraya logo',
    anchor: oneCellAnchor(
      2,
      'Moraya logo',
      'rId1',
      FIRST,
      17195,
      1,
      8429,
      logoWidthPx,
      logoHeightPx,
    ),
  });

  /* ---- Sheet xml ---- */
  const colsXml = widths
    .map(
      (width, index) =>
        `<col min="${FIRST + index + 1}" max="${FIRST + index + 1}" width="${width}" customWidth="1"/>`,
    )
    .join('');

  const mergeXml =
    grid.merges.length > 0
      ? `<mergeCells count="${grid.merges.length}">${grid.merges
          .map((merge) => `<mergeCell ref="${merge}"/>`)
          .join('')}</mergeCells>`
      : '';

  const landscape = columns.length > 6;

  const xml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
    `<dimension ref="A1:${columnName(LAST)}${Math.max(lastRow, 1)}"/>` +
    '<sheetViews><sheetView workbookViewId="0"/></sheetViews>' +
    '<sheetFormatPr defaultColWidth="9" defaultRowHeight="15"/>' +
    `<cols>${colsXml}</cols>` +
    `<sheetData>${grid.xml()}</sheetData>` +
    mergeXml +
    '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>' +
    `<pageSetup paperSize="9" orientation="${landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/>` +
    `<headerFooter><oddFooter>${xmlEscape('&R&8Page &P of &N')}</oddFooter></headerFooter>` +
    '<drawing r:id="rId1"/>' +
    '</worksheet>';

  return { xml, headerRow, lastRow, lastCol: LAST, images };
}

/**
 * Writes one table value (body or total). Money is a number in rupees (the
 * bill's "General" format: 35000, or 0.00 when there are paise), counts use
 * #,##0, dates are real dates shown dd-mm-yyyy like the on-screen report.
 */
function writeValue(
  put: (
    row: number,
    col: number,
    value: string | number | null,
    spec: StyleSpec,
    formula?: string,
  ) => void,
  row: number,
  col: number,
  column: ReportColumn,
  value: CellValue,
  border: BorderSpec,
  total: boolean,
  formula?: string,
): void {
  const font = { name: CALIBRI, size: 12, ...(total ? { bold: true } : {}) };
  const align = isNumeric(column) ? 'right' : column.align;

  const base: StyleSpec = {
    font,
    v: 'center',
    border,
    h: align,
    ...(align === 'right' ? { indent: 1 } : {}),
  };

  if (value === null || value === undefined || value === '') {
    put(row, col, null, base);

    return;
  }

  if (column.type === 'money' && typeof value === 'number') {
    put(
      row,
      col,
      value / 100,
      { ...base, numFmt: value % 100 === 0 ? 'General' : '0.00' },
      formula,
    );

    return;
  }

  if (column.type === 'number' && typeof value === 'number') {
    put(row, col, value, { ...base, numFmt: '#,##0' }, formula);

    return;
  }

  if (column.type === 'date' && isIsoDate(value) && !total) {
    const serial = excelSerial(value);

    if (serial !== null) {
      put(row, col, serial, {
        ...base,
        h: 'center',
        numFmt: 'dd\\-mm\\-yyyy',
      });

      return;
    }
  }

  const text =
    column.type === 'status' ? statusLabel(String(value)) : String(value);

  put(row, col, text, { ...base, wrap: true });
}

/* ------------------------------------------------------------- workbook */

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
  const book = new StyleBook();
  const sheet = buildSheet(withCompany, book);
  const encoder = new TextEncoder();

  const hasJpeg = sheet.images.some((image) => image.extension === 'jpeg');

  const contentTypes =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Default Extension="png" ContentType="image/png"/>' +
    (hasJpeg ? '<Default Extension="jpeg" ContentType="image/jpeg"/>' : '') +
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

  // Print area = the bill block (B..last column), the table header repeats on
  // every printed page.
  const quoted = xmlEscape(`'${sheetName.replace(/'/g, "''")}'`);
  const definedNames =
    '<definedNames>' +
    `<definedName name="_xlnm.Print_Area" localSheetId="0">${quoted}!$B$1:$${columnName(sheet.lastCol)}$${sheet.lastRow}</definedName>` +
    `<definedName name="_xlnm.Print_Titles" localSheetId="0">${quoted}!$${sheet.headerRow}:$${sheet.headerRow}</definedName>` +
    '</definedNames>';

  const workbook =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheets><sheet name="${xmlEscape(sheetName)}" sheetId="1" r:id="rId1"/></sheets>` +
    `${definedNames}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;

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

  const drawing =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" ' +
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    sheet.images.map((image) => image.anchor).join('') +
    '</xdr:wsDr>';

  const drawingRelationships =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    sheet.images
      .map(
        (image, index) =>
          `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${image.path.split('/').pop()}"/>`,
      )
      .join('') +
    '</Relationships>';

  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': encoder.encode(contentTypes),
    '_rels/.rels': encoder.encode(rootRelationships),
    'xl/workbook.xml': encoder.encode(workbook),
    'xl/_rels/workbook.xml.rels': encoder.encode(workbookRelationships),
    'xl/styles.xml': encoder.encode(book.xml()),
    'xl/worksheets/sheet1.xml': encoder.encode(sheet.xml),
    'xl/worksheets/_rels/sheet1.xml.rels': encoder.encode(sheetRelationships),
    'xl/drawings/drawing1.xml': encoder.encode(drawing),
    'xl/drawings/_rels/drawing1.xml.rels': encoder.encode(drawingRelationships),
  };

  for (const image of sheet.images) {
    files[image.path] = image.bytes;
  }

  return zipSync(files);
}
