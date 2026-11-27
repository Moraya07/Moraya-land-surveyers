
import { zipSync } from 'fflate';

import type {
  ReportColumn,
  ReportResult,
} from '../reports/core';

interface SheetCell {
  value: string | number | null;
  kind: 'text' | 'number' | 'money';
  bold?: boolean;
}

type SheetRow = SheetCell[];

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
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
    .replace(/[\[\]:*?/\\]/g, ' ')
    .trim()
    .slice(0, 31);

  return cleaned || 'Report';
}

function filterSummary(
  filters: Record<string, string | null>,
): string {
  const values = Object.entries(filters)
    .filter((entry): entry is [string, string] =>
      entry[1] !== null && entry[1] !== '',
    )
    .map(([key, value]) => `${key}: ${value}`);

  return values.length > 0
    ? values.join(' | ')
    : 'No additional filters';
}

function createReportRow(
  columns: ReportColumn[],
  values: Record<string, string | number | null>,
  bold = false,
): SheetRow {
  return columns.map((column) => {
    const value = values[column.key] ?? null;

    if (column.type === 'money') {
      return {
        value:
          typeof value === 'number'
            ? value / 100
            : value,
        kind: 'money',
        bold,
      };
    }

    if (column.type === 'number') {
      return {
        value,
        kind:
          typeof value === 'number'
            ? 'number'
            : 'text',
        bold,
      };
    }

    return {
      value,
      kind: 'text',
      bold,
    };
  });
}

function buildTotalsRow(
  result: ReportResult,
): Record<string, string | number | null> {
  const totals: Record<string, string | number | null> = {};

  result.columns.forEach((column, index) => {
    totals[column.key] =
      index === 0
        ? 'TOTAL'
        : result.totals[column.key] ?? null;
  });

  return totals;
}

function cellXml(
  cell: SheetCell,
  rowNumber: number,
  columnIndex: number,
): string {
  const reference = `${columnName(columnIndex)}${rowNumber}`;

  if (cell.value === null || cell.value === undefined) {
    return `<c r="${reference}"/>`;
  }

  const style =
    cell.kind === 'money'
      ? cell.bold ? 3 : 2
      : cell.bold ? 1 : 0;

  if (
    cell.kind !== 'text' &&
    typeof cell.value === 'number' &&
    Number.isFinite(cell.value)
  ) {
    return (
      `<c r="${reference}" s="${style}">` +
      `<v>${cell.value}</v>` +
      '</c>'
    );
  }

  const text = xmlEscape(String(cell.value));

  return (
    `<c r="${reference}" s="${style}" t="inlineStr">` +
    `<is><t xml:space="preserve">${text}</t></is>` +
    '</c>'
  );
}

function estimateColumnWidths(
  result: ReportResult,
): number[] {
  return result.columns.map((column) => {
    let maximum = column.label.length;

    for (const row of result.rows) {
      const value = row[column.key];

      if (value !== null && value !== undefined) {
        maximum = Math.max(maximum, String(value).length);
      }
    }

    if (column.type === 'money') {
      maximum = Math.max(maximum, 14);
    }

    if (column.type === 'date') {
      maximum = Math.max(maximum, 12);
    }

    return Math.min(50, Math.max(10, maximum + 2));
  });
}

function buildWorksheetXml(
  result: ReportResult,
  company: { name: string },
): string {
  const columns = result.columns;
  const rows: SheetRow[] = [];

  const textRow = (value: string): SheetRow => [
    { value, kind: 'text', bold: true },
  ];

  rows.push(textRow(company.name || 'MORAYA LAND SURVEYORS'));
  rows.push(textRow(result.title));
  rows.push(
    textRow(
      `Period: ${result.period.label} (${result.period.from} to ${result.period.to})`,
    ),
  );
  rows.push(textRow(`Filters: ${filterSummary(result.filters)}`));
  rows.push([]);

  const headerRowNumber = rows.length + 1;

  rows.push(
    columns.map((column) => ({
      value: column.label,
      kind: 'text',
      bold: true,
    })),
  );

  for (const reportRow of result.rows) {
    rows.push(createReportRow(columns, reportRow));
  }

  if (Object.keys(result.totals).length > 0) {
    rows.push(
      createReportRow(
        columns,
        buildTotalsRow(result),
        true,
      ),
    );
  }

  if (result.pending || result.notes.length > 0) {
    rows.push([]);

    if (result.pending) {
      rows.push(textRow('PENDING SUMMARY'));

      for (const [key, value] of Object.entries(result.pending)) {
        rows.push([
          { value: key, kind: 'text' },
          { value: value / 100, kind: 'money' },
        ]);
      }
    }

    if (result.notes.length > 0) {
      rows.push(textRow('NOTES'));

      for (const note of result.notes) {
        rows.push([
          { value: note, kind: 'text' },
        ]);
      }
    }
  }

  const widths = estimateColumnWidths(result);

  const columnsXml = widths
    .map(
      (width, index) =>
        `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
    )
    .join('');

  const rowsXml = rows
    .map((row, rowIndex) => {
      const rowNumber = rowIndex + 1;

      const cellsXml = row
        .map((cell, columnIndex) =>
          cellXml(cell, rowNumber, columnIndex),
        )
        .join('');

      return `<row r="${rowNumber}">${cellsXml}</row>`;
    })
    .join('');

  const lastColumn = columnName(
    Math.max(0, columns.length - 1),
  );

  const lastRow = Math.max(1, rows.length);

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<dimension ref="A1:${lastColumn}${lastRow}"/>` +
    '<sheetViews><sheetView workbookViewId="0">' +
    `<pane ySplit="${headerRowNumber}" topLeftCell="A${headerRowNumber + 1}" activePane="bottomLeft" state="frozen"/>` +
    '</sheetView></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="15"/>' +
    `<cols>${columnsXml}</cols>` +
    `<sheetData>${rowsXml}</sheetData>` +
    '</worksheet>'
  );
}

function buildStylesXml(): string {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="1">' +
    '<numFmt numFmtId="164" formatCode="[&gt;=10000000]##\\,##\\,##\\,##0.00;[&gt;=100000]##\\,##\\,##0.00;##,##0.00"/>' +
    '</numFmts>' +
    '<fonts count="2">' +
    '<font><sz val="10"/><name val="Arial"/></font>' +
    '<font><b/><sz val="10"/><name val="Arial"/></font>' +
    '</fonts>' +
    '<fills count="2">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '</fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>' +
    '</cellStyleXfs>' +
    '<cellXfs count="4">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '</cellXfs>' +
    '<cellStyles count="1">' +
    '<cellStyle name="Normal" xfId="0" builtinId="0"/>' +
    '</cellStyles>' +
    '</styleSheet>'
  );
}

export function renderReportXlsx(
  result: ReportResult,
  company: { name: string },
): Uint8Array {
  const sheetName = safeSheetName(result.title);
  const worksheet = buildWorksheetXml(result, company);

  const contentTypes =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '</Types>';

  const rootRelationships =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const workbook =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheets><sheet name="${xmlEscape(sheetName)}" sheetId="1" r:id="rId1"/></sheets>` +
    '</workbook>';

  const workbookRelationships =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>';

  const encoder = new TextEncoder();

  return zipSync({
    '[Content_Types].xml': encoder.encode(contentTypes),
    '_rels/.rels': encoder.encode(rootRelationships),
    'xl/workbook.xml': encoder.encode(workbook),
    'xl/_rels/workbook.xml.rels': encoder.encode(workbookRelationships),
    'xl/styles.xml': encoder.encode(buildStylesXml()),
    'xl/worksheets/sheet1.xml': encoder.encode(worksheet),
  });
}
