
import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';

import { formatInr } from '../lib/money';
import type { ReportResult } from '../reports/core';

export interface InvoicePrintData {
  company: {
    name: string;
    servicesLine: string;
    address: string;
    mobiles: string[];
    pan: string;
    gstin: string | null;
  };
  bank: {
    accountHolder: string;
    bankName: string;
    accountNumber: string;
    ifsc: string;
    branch: string;
    upiId: string | null;
  };
  invoiceNoDisplay: string;
  invoiceDate: string;
  clientName: string;
  siteLine: string;
  items: {
    lineNo: number;
    description: string;
    quantity: number;
    unit: string;
    ratePaise: number;
    amountPaise: number;
  }[];
  totalPaise: number;
  amountInWords: string;
  visitDates: string[];
  contactNote: string;
  signatoryLabel: string;
  status: string;
}

interface PdfFonts {
  regular: PDFFont;
  bold: PDFFont;
}

interface PdfPageState {
  page: PDFPage;
  width: number;
  height: number;
}

const BLACK = rgb(0, 0, 0);
const DARK_GREY = rgb(0.25, 0.25, 0.25);
const MID_GREY = rgb(0.55, 0.55, 0.55);
const LIGHT_GREY = rgb(0.93, 0.93, 0.93);
const WHITE = rgb(1, 1, 1);
const LINE_GREY = rgb(0.72, 0.72, 0.72);
const MARGIN = 36;

function printableText(value: string): string {
  return value
    .replace(/₹/g, '')
    .replace(/[^\x20-\xFF]/g, '?')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateText(
  value: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string {
  const text = printableText(value);

  if (font.widthOfTextAtSize(text, size) <= maxWidth) {
    return text;
  }

  const suffix = '...';
  const suffixWidth = font.widthOfTextAtSize(suffix, size);

  if (suffixWidth >= maxWidth) {
    return '';
  }

  let low = 0;
  let high = text.length;

  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const candidate = `${text.slice(0, middle)}${suffix}`;

    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }

  return `${text.slice(0, low).trimEnd()}${suffix}`;
}

function drawText(
  page: PDFPage,
  text: string,
  x: number,
  top: number,
  size: number,
  font: PDFFont,
  color = BLACK,
): void {
  page.drawText(printableText(text), {
    x,
    y: page.getHeight() - top - size,
    size,
    font,
    color,
  });
}

function drawRightText(
  page: PDFPage,
  text: string,
  right: number,
  top: number,
  size: number,
  font: PDFFont,
  color = BLACK,
): void {
  const safe = printableText(text);
  const width = font.widthOfTextAtSize(safe, size);

  drawText(page, safe, right - width, top, size, font, color);
}

function drawCenteredText(
  page: PDFPage,
  text: string,
  top: number,
  size: number,
  font: PDFFont,
  color = BLACK,
): void {
  const safe = printableText(text);
  const width = font.widthOfTextAtSize(safe, size);

  drawText(
    page,
    safe,
    Math.max(MARGIN, (page.getWidth() - width) / 2),
    top,
    size,
    font,
    color,
  );
}

function drawRule(
  page: PDFPage,
  x1: number,
  x2: number,
  top: number,
  thickness = 0.6,
  color = LINE_GREY,
): void {
  page.drawLine({
    start: { x: x1, y: page.getHeight() - top },
    end: { x: x2, y: page.getHeight() - top },
    thickness,
    color,
  });
}

function drawVerticalRule(
  page: PDFPage,
  x: number,
  top: number,
  bottom: number,
  thickness = 0.5,
  color = LINE_GREY,
): void {
  page.drawLine({
    start: { x, y: page.getHeight() - top },
    end: { x, y: page.getHeight() - bottom },
    thickness,
    color,
  });
}

function drawCellText(
  page: PDFPage,
  value: string,
  x: number,
  right: number,
  top: number,
  size: number,
  font: PDFFont,
  align: 'left' | 'right' | 'center',
): void {
  const padding = 5;
  const available = Math.max(0, right - x - padding * 2);
  const safe = truncateText(value, font, size, available);
  const textWidth = font.widthOfTextAtSize(safe, size);

  let textX = x + padding;

  if (align === 'right') {
    textX = right - padding - textWidth;
  } else if (align === 'center') {
    textX = x + (right - x - textWidth) / 2;
  }

  drawText(page, safe, textX, top, size, font);
}

function createPage(
  document: PDFDocument,
  landscape: boolean,
): PdfPageState {
  const page = document.addPage(
    landscape
      ? [PageSizes.A4[1], PageSizes.A4[0]]
      : PageSizes.A4,
  );

  const size = page.getSize();

  return {
    page,
    width: size.width,
    height: size.height,
  };
}

function formatGeneratedAt(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date) + ' IST';
}

function reportFilterSummary(
  filters: Record<string, string | null>,
): string {
  const entries = Object.entries(filters)
    .filter((entry): entry is [string, string] =>
      entry[1] !== null && entry[1] !== '',
    )
    .map(([key, value]) => `${key}: ${value}`);

  return entries.length > 0
    ? entries.join(' | ')
    : 'No additional filters';
}

function reportCellValue(
  value: string | number | null,
  type: ReportResult['columns'][number]['type'],
): string {
  if (value === null || value === undefined) {
    return '';
  }

  if (type === 'money' && typeof value === 'number') {
    return formatInr(value);
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }

  return String(value);
}

function reportColumnWidths(
  result: ReportResult,
  availableWidth: number,
): number[] {
  const weights = result.columns.map((column) => {
    switch (column.type) {
      case 'money':
        return 1.35;
      case 'number':
        return 0.85;
      case 'date':
        return 1.05;
      case 'status':
        return 1;
      case 'text':
        return 2;
    }
  });

  const totalWeight = weights.reduce(
    (total, value) => total + value,
    0,
  );

  return weights.map(
    (weight) => (availableWidth * weight) / totalWeight,
  );
}

function reportTotalsRow(
  result: ReportResult,
): Record<string, string | number | null> {
  const row: Record<string, string | number | null> = {};

  result.columns.forEach((column, index) => {
    if (index === 0) {
      row[column.key] = 'TOTAL';
      return;
    }

    row[column.key] =
      result.totals[column.key] ?? null;
  });

  return row;
}

export async function renderReportPdf(
  result: ReportResult,
  company: { name: string; address: string },
): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const fonts: PdfFonts = {
    regular: await document.embedFont(StandardFonts.Helvetica),
    bold: await document.embedFont(StandardFonts.HelveticaBold),
  };

  const landscape = result.columns.length > 6;
  const margin = MARGIN;
  const pageWidth = landscape ? PageSizes.A4[1] : PageSizes.A4[0];
  const contentWidth = pageWidth - margin * 2;
  const widths = reportColumnWidths(result, contentWidth);
  const pages: PdfPageState[] = [];

  let state = createPage(document, landscape);
  pages.push(state);

  let cursor = 0;

  const addPage = (): void => {
    state = createPage(document, landscape);
    pages.push(state);
    cursor = 0;
  };

  const drawReportHeader = (): number => {
    const page = state.page;

    drawText(
      page,
      company.name || 'MORAYA LAND SURVEYORS',
      margin,
      32,
      13,
      fonts.bold,
    );

    if (company.address) {
      drawText(
        page,
        company.address,
        margin,
        50,
        8,
        fonts.regular,
        DARK_GREY,
      );
    }

    const titleTop = 72;

    drawText(
      page,
      result.title,
      margin,
      titleTop,
      15,
      fonts.bold,
    );

    const titleWidth = fonts.bold.widthOfTextAtSize(
      printableText(result.title),
      15,
    );

    drawText(
      page,
      result.official ? 'OFFICIAL' : 'NOT OFFICIAL',
      Math.min(
        page.getWidth() - margin - 90,
        margin + titleWidth + 14,
      ),
      titleTop + 2,
      8,
      fonts.bold,
      DARK_GREY,
    );

    drawText(
      page,
      `Period: ${result.period.label} (${result.period.from} to ${result.period.to})`,
      margin,
      96,
      8,
      fonts.regular,
    );

    drawText(
      page,
      `Filters: ${reportFilterSummary(result.filters)}`,
      margin,
      110,
      7,
      fonts.regular,
      DARK_GREY,
    );

    drawText(
      page,
      `Generated ${formatGeneratedAt(result.generatedAt)}`,
      margin,
      123,
      7,
      fonts.regular,
      DARK_GREY,
    );

    drawText(
      page,
      'All amounts in INR',
      margin,
      137,
      8,
      fonts.bold,
    );

    let nextTop = 154;

    if (result.subject) {
      const subjectParts = [
        result.subject.employeeName,
        result.subject.employeeCode,
        result.subject.designation,
        result.subject.siteName,
        result.subject.siteLocation,
        result.subject.clientName,
      ].filter((value): value is string => Boolean(value));

      if (subjectParts.length > 0) {
        drawText(
          page,
          `Subject: ${subjectParts.join(' | ')}`,
          margin,
          nextTop,
          7,
          fonts.regular,
        );

        nextTop += 15;
      }
    }

    return nextTop;
  };

  const drawTableHeader = (top: number): number => {
    const page = state.page;
    const rowHeight = 25;

    page.drawRectangle({
      x: margin,
      y: page.getHeight() - top - rowHeight,
      width: contentWidth,
      height: rowHeight,
      color: LIGHT_GREY,
      borderColor: LINE_GREY,
      borderWidth: 0.5,
    });

    let x = margin;

    result.columns.forEach((column, index) => {
      const right = x + (widths[index] ?? 0);

      drawCellText(
        page,
        column.label,
        x,
        right,
        top + 7,
        7,
        fonts.bold,
        column.align,
      );

      if (index > 0) {
        drawVerticalRule(
          page,
          x,
          top,
          top + rowHeight,
          0.4,
        );
      }

      x = right;
    });

    return top + rowHeight;
  };

  const drawDataRow = (
    row: Record<string, string | number | null>,
    top: number,
    bold = false,
  ): number => {
    const page = state.page;
    const rowHeight = 22;

    drawRule(
      page,
      margin,
      margin + contentWidth,
      top + rowHeight,
      0.45,
    );

    let x = margin;

    result.columns.forEach((column, index) => {
      const right = x + (widths[index] ?? 0);
      const value = reportCellValue(
        row[column.key] ?? null,
        column.type,
      );

      drawCellText(
        page,
        value,
        x,
        right,
        top + 6,
        7,
        bold ? fonts.bold : fonts.regular,
        column.align,
      );

      if (index > 0) {
        drawVerticalRule(
          page,
          x,
          top,
          top + rowHeight,
          0.35,
        );
      }

      x = right;
    });

    return top + rowHeight;
  };

  cursor = drawReportHeader();
  cursor = drawTableHeader(cursor);

  for (const row of result.rows) {
    if (cursor + 22 > state.height - 54) {
      addPage();
      cursor = drawReportHeader();
      cursor = drawTableHeader(cursor);
    }

    cursor = drawDataRow(row, cursor);
  }

  if (Object.keys(result.totals).length > 0) {
    if (cursor + 22 > state.height - 54) {
      addPage();
      cursor = drawReportHeader();
      cursor = drawTableHeader(cursor);
    }

    cursor = drawDataRow(reportTotalsRow(result), cursor, true);
  }

  const drawAdditionalLine = (
    label: string,
    value: string,
    bold = false,
  ): void => {
    const needed = 18;

    if (cursor + needed > state.height - 54) {
      addPage();
      cursor = 42;
    }

    drawText(
      state.page,
      label,
      margin,
      cursor + 3,
      8,
      bold ? fonts.bold : fonts.regular,
    );

    drawRightText(
      state.page,
      value,
      state.width - margin,
      cursor + 3,
      8,
      bold ? fonts.bold : fonts.regular,
    );

    cursor += needed;
  };

  if (result.pending) {
    if (cursor + 24 > state.height - 54) {
      addPage();
      cursor = 42;
    }

    cursor += 12;

    drawText(
      state.page,
      'PENDING SUMMARY',
      margin,
      cursor,
      9,
      fonts.bold,
    );

    cursor += 17;

    for (const [key, value] of Object.entries(result.pending)) {
      drawAdditionalLine(key, formatInr(value));
    }
  }

  if (result.notes.length > 0) {
    if (cursor + 24 > state.height - 54) {
      addPage();
      cursor = 42;
    }

    cursor += 12;

    drawText(
      state.page,
      'NOTES',
      margin,
      cursor,
      9,
      fonts.bold,
    );

    cursor += 17;

    for (const note of result.notes) {
      const safe = printableText(note);

      if (cursor + 18 > state.height - 54) {
        addPage();
        cursor = 42;
      }

      drawText(
        state.page,
        `- ${safe}`,
        margin,
        cursor,
        7,
        fonts.regular,
      );

      cursor += 14;
    }
  }

  pages.forEach((pageState, index) => {
    drawRule(
      pageState.page,
      margin,
      pageState.width - margin,
      pageState.height - 39,
      0.5,
    );

    drawText(
      pageState.page,
      `Page ${index + 1} of ${pages.length}`,
      pageState.width - margin - 65,
      pageState.height - 30,
      7,
      fonts.regular,
      DARK_GREY,
    );
  });

  return document.save();
}

function formatDateForInvoice(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    return value;
  }

  return `${match[3]}/${match[2]}/${match[1]}`;
}

function drawInvoiceTableHeader(
  page: PDFPage,
  fonts: PdfFonts,
  top: number,
  left: number,
  widths: number[],
): number {
  const headers = [
    'Sr',
    'Description',
    'Qty',
    'Unit',
    'Rate',
    'Amount',
  ];
  const rowHeight = 25;
  const totalWidth = widths.reduce(
    (total, width) => total + width,
    0,
  );

  page.drawRectangle({
    x: left,
    y: page.getHeight() - top - rowHeight,
    width: totalWidth,
    height: rowHeight,
    color: LIGHT_GREY,
    borderColor: BLACK,
    borderWidth: 0.7,
  });

  let x = left;

  headers.forEach((header, index) => {
    const width = widths[index] ?? 0;

    drawCellText(
      page,
      header,
      x,
      x + width,
      top + 7,
      7,
      fonts.bold,
      index >= 2 ? 'right' : 'left',
    );

    if (index > 0) {
      drawVerticalRule(
        page,
        x,
        top,
        top + rowHeight,
        0.5,
        BLACK,
      );
    }

    x += width;
  });

  return top + rowHeight;
}

function drawInvoiceItemRow(
  page: PDFPage,
  fonts: PdfFonts,
  item: InvoicePrintData['items'][number],
  top: number,
  left: number,
  widths: number[],
): number {
  const values = [
    String(item.lineNo),
    item.description,
    String(item.quantity),
    item.unit,
    formatInr(item.ratePaise),
    formatInr(item.amountPaise),
  ];
  const rowHeight = 27;
  const totalWidth = widths.reduce(
    (total, width) => total + width,
    0,
  );

  page.drawRectangle({
    x: left,
    y: page.getHeight() - top - rowHeight,
    width: totalWidth,
    height: rowHeight,
    borderColor: LINE_GREY,
    borderWidth: 0.45,
  });

  let x = left;

  values.forEach((value, index) => {
    const width = widths[index] ?? 0;

    drawCellText(
      page,
      value,
      x,
      x + width,
      top + 8,
      7,
      fonts.regular,
      index >= 2 ? 'right' : 'left',
    );

    if (index > 0) {
      drawVerticalRule(
        page,
        x,
        top,
        top + rowHeight,
        0.4,
      );
    }

    x += width;
  });

  return top + rowHeight;
}

function wrapText(
  value: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const words = printableText(value).split(' ').filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;

    if (
      font.widthOfTextAtSize(candidate, size) <= maxWidth
    ) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
      }

      current = truncateText(word, font, size, maxWidth);
    }
  }

  if (current) {
    lines.push(current);
  }

  return lines;
}

export async function renderInvoicePdf(
  data: InvoicePrintData,
): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const fonts: PdfFonts = {
    regular: await document.embedFont(StandardFonts.Helvetica),
    bold: await document.embedFont(StandardFonts.HelveticaBold),
  };

  const pages: PDFPage[] = [];
  const left = MARGIN;
  const pageWidth = PageSizes.A4[0];
  const contentWidth = pageWidth - left * 2;
  const widths = [28, 205, 48, 48, 86, 85];
  const tableWidth = widths.reduce(
    (total, width) => total + width,
    0,
  );

  let page = document.addPage(PageSizes.A4);
  pages.push(page);
  let cursor = 0;

  const addPage = (): void => {
    page = document.addPage(PageSizes.A4);
    pages.push(page);
    cursor = 40;
  };

  const ensureSpace = (height: number): void => {
    if (cursor + height > page.getHeight() - 55) {
      addPage();
    }
  };

  drawCenteredText(
    page,
    data.company.name || 'MORAYA LAND SURVEYORS',
    35,
    15,
    fonts.bold,
  );

  cursor = 57;

  if (data.company.servicesLine) {
    drawCenteredText(
      page,
      data.company.servicesLine,
      cursor,
      8,
      fonts.regular,
      DARK_GREY,
    );
    cursor += 14;
  }

  if (data.company.address) {
    drawCenteredText(
      page,
      data.company.address,
      cursor,
      8,
      fonts.regular,
      DARK_GREY,
    );
    cursor += 14;
  }

  if (data.company.mobiles.length > 0) {
    drawCenteredText(
      page,
      data.company.mobiles.join(' / '),
      cursor,
      8,
      fonts.regular,
    );
    cursor += 13;
  }

  const taxLines = [
    data.company.pan ? `PAN: ${data.company.pan}` : '',
    data.company.gstin ? `GSTIN: ${data.company.gstin}` : '',
  ].filter(Boolean);

  if (taxLines.length > 0) {
    drawCenteredText(
      page,
      taxLines.join('     '),
      cursor,
      8,
      fonts.regular,
    );
    cursor += 15;
  }

  drawRule(page, left, pageWidth - left, cursor + 3, 0.8, BLACK);
  cursor += 13;

  drawCenteredText(page, 'INVOICE', cursor, 13, fonts.bold);

  if (data.status === 'DRAFT') {
    drawRightText(
      page,
      'DRAFT',
      pageWidth - left,
      cursor,
      10,
      fonts.bold,
    );
  }

  cursor += 27;

  drawText(
    page,
    `Bill No.: ${data.invoiceNoDisplay}`,
    left,
    cursor,
    9,
    fonts.bold,
  );

  drawRightText(
    page,
    `Date: ${formatDateForInvoice(data.invoiceDate)}`,
    pageWidth - left,
    cursor,
    9,
    fonts.bold,
  );

  cursor += 22;

  drawText(
    page,
    `To: ${data.clientName}`,
    left,
    cursor,
    9,
    fonts.regular,
  );

  cursor += 17;

  const siteLines = wrapText(
    `Site: ${data.siteLine}`,
    fonts.regular,
    8,
    contentWidth,
  );

  for (const line of siteLines) {
    drawText(page, line, left, cursor, 8, fonts.regular);
    cursor += 13;
  }

  cursor += 8;
  cursor = drawInvoiceTableHeader(
    page,
    fonts,
    cursor,
    left,
    widths,
  );

  for (const item of data.items) {
    if (cursor + 27 > page.getHeight() - 55) {
      addPage();
      cursor = drawInvoiceTableHeader(
        page,
        fonts,
        cursor,
        left,
        widths,
      );
    }

    cursor = drawInvoiceItemRow(
      page,
      fonts,
      item,
      cursor,
      left,
      widths,
    );
  }

  ensureSpace(35);

  drawRule(
    page,
    left,
    left + tableWidth,
    cursor + 2,
    0.8,
    BLACK,
  );

  drawRightText(
    page,
    `Total: ${formatInr(data.totalPaise)}`,
    left + tableWidth,
    cursor + 10,
    10,
    fonts.bold,
  );

  cursor += 32;

  const amountLines = wrapText(
    `Amount in words: ${data.amountInWords}`,
    fonts.regular,
    8,
    contentWidth,
  );

  ensureSpace(amountLines.length * 13 + 12);

  for (const line of amountLines) {
    drawText(page, line, left, cursor, 8, fonts.regular);
    cursor += 13;
  }

  if (data.visitDates.length > 0) {
    const visitText =
      `Visit dates: ${data.visitDates.map(formatDateForInvoice).join(', ')}`;

    const visitLines = wrapText(
      visitText,
      fonts.regular,
      7,
      contentWidth,
    );

    ensureSpace(visitLines.length * 12 + 8);

    cursor += 5;

    for (const line of visitLines) {
      drawText(page, line, left, cursor, 7, fonts.regular);
      cursor += 12;
    }
  }

  cursor += 10;
  ensureSpace(90);

  drawRule(page, left, pageWidth - left, cursor, 0.7, BLACK);
  cursor += 10;

  drawText(page, 'Bank Details', left, cursor, 9, fonts.bold);
  cursor += 17;

  const bankLines = [
    data.bank.accountHolder
      ? `Account holder: ${data.bank.accountHolder}`
      : '',
    data.bank.bankName
      ? `Bank: ${data.bank.bankName}`
      : '',
    data.bank.accountNumber
      ? `Account no.: ${data.bank.accountNumber}`
      : '',
    data.bank.ifsc
      ? `IFSC: ${data.bank.ifsc}`
      : '',
    data.bank.branch
      ? `Branch: ${data.bank.branch}`
      : '',
    data.bank.upiId
      ? `UPI: ${data.bank.upiId}`
      : '',
  ].filter(Boolean);

  for (const line of bankLines) {
    ensureSpace(14);
    drawText(page, line, left, cursor, 7, fonts.regular);
    cursor += 12;
  }

  if (data.contactNote) {
    const contactLines = wrapText(
      data.contactNote,
      fonts.regular,
      7,
      contentWidth,
    );

    ensureSpace(contactLines.length * 12 + 12);
    cursor += 8;

    for (const line of contactLines) {
      drawText(page, line, left, cursor, 7, fonts.regular);
      cursor += 12;
    }
  }

  if (data.signatoryLabel) {
    ensureSpace(70);

    drawRightText(
      page,
      data.signatoryLabel,
      pageWidth - left,
      cursor + 48,
      8,
      fonts.bold,
    );
  }

  pages.forEach((invoicePage, index) => {
    drawRule(
      invoicePage,
      left,
      pageWidth - left,
      invoicePage.getHeight() - 39,
      0.5,
    );

    drawRightText(
      invoicePage,
      `Page ${index + 1} of ${pages.length}`,
      pageWidth - left,
      invoicePage.getHeight() - 30,
      7,
      fonts.regular,
      DARK_GREY,
    );
  });

  return document.save();
}
