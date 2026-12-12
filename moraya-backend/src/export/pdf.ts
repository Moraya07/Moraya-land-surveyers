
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
import { LOGO_HEIGHT, LOGO_WIDTH, logoPngBytes } from './logo';

export { renderReportPdf } from './reportPdf';

export interface InvoicePrintData {
  company: {
    name: string;
    servicesLine: string;
    address: string;
    mobiles: string[];
    pan: string;
    email: string;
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
  /** Signature image bytes. PNG and JPEG are drawn; WebP cannot be embedded by pdf-lib and is skipped. */
  signatureImage?: { contentType: string; bytes: Uint8Array } | null;
  status: string;
}

/*
 * The invoice PDF follows the "BILL 1" sheet of INVOICE_MS_25.xlsx
 * (see BILL_SPEC.md): letterhead, INVOICE box, To / Site / Bill no / Date,
 * items table, Total Amount, amount in words, signature, bank details,
 * footer note + email. The visit dates ("SITE DETAILS") table is not drawn.
 * Fonts: Times (letterhead, bank, footer) and Helvetica (Calibri on the sheet).
 */

interface BillFonts {
  sans: PDFFont;
  sansBold: PDFFont;
  serif: PDFFont;
  serifBold: PDFFont;
  serifBoldItalic: PDFFont;
}

const BLACK = rgb(0, 0, 0);
const GREY = rgb(0.35, 0.35, 0.35);
const PINK = rgb(1, 0, 0.4); // FFFF0066 on the sheet
const BLUE = rgb(0.2, 0.4, 1); // FF3366FF
const NAVY = rgb(0.125, 0.22, 0.392); // 203864

const LEFT = 40;
const CONTENT_WIDTH = 515;
/** Sr. No. | Work Description | Qty | Unit | Rate | Amount (sum = CONTENT_WIDTH). */
const COLUMN_WIDTHS = [50, 215, 45, 55, 70, 80];
const MEDIUM = 1.5;
const THIN = 0.75;
const THICK = 3;
const ITEM_MIN_HEIGHT = 58.5; // row 15 of the sheet
const BOTTOM_MARGIN = 50;

/** Text for the standard PDF fonts: keeps spacing, replaces what they cannot draw. */
function latin(value: string): string {
  return value
    .replace(/₹/g, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\xFF]/g, '?');
}

/** Same as latin(), with white space collapsed (for measuring and wrapping). */
function printableText(value: string): string {
  return latin(value).replace(/\s+/g, ' ').trim();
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

  if (font.widthOfTextAtSize(suffix, size) >= maxWidth) {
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

    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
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

/** Draws text whose top edge is `top` (measured from the top of the page). */
function drawText(
  page: PDFPage,
  text: string,
  x: number,
  top: number,
  size: number,
  font: PDFFont,
  color = BLACK,
): void {
  page.drawText(latin(text), {
    x,
    y: page.getHeight() - top - size * 0.82,
    size,
    font,
    color,
  });
}

function drawCenteredIn(
  page: PDFPage,
  text: string,
  x1: number,
  x2: number,
  top: number,
  size: number,
  font: PDFFont,
  color = BLACK,
): void {
  const safe = latin(text);
  const width = font.widthOfTextAtSize(safe, size);

  drawText(page, safe, x1 + Math.max(0, (x2 - x1 - width) / 2), top, size, font, color);
}

function drawRightAt(
  page: PDFPage,
  text: string,
  right: number,
  top: number,
  size: number,
  font: PDFFont,
  color = BLACK,
): void {
  const safe = latin(text);

  drawText(page, safe, right - font.widthOfTextAtSize(safe, size), top, size, font, color);
}

function hLine(
  page: PDFPage,
  x1: number,
  x2: number,
  top: number,
  thickness: number,
  color = BLACK,
): void {
  page.drawLine({
    start: { x: x1, y: page.getHeight() - top },
    end: { x: x2, y: page.getHeight() - top },
    thickness,
    color,
  });
}

function vLine(
  page: PDFPage,
  x: number,
  top: number,
  bottom: number,
  thickness: number,
): void {
  page.drawLine({
    start: { x, y: page.getHeight() - top },
    end: { x, y: page.getHeight() - bottom },
    thickness,
    color: BLACK,
  });
}

function strokeBox(
  page: PDFPage,
  x: number,
  top: number,
  width: number,
  height: number,
  thickness: number,
): void {
  page.drawRectangle({
    x,
    y: page.getHeight() - top - height,
    width,
    height,
    borderColor: BLACK,
    borderWidth: thickness,
  });
}

/** "2026-09-20" -> "20-09-2026" (or with "/"). Other text is returned as it is. */
function formatBillDate(value: string, separator: '-' | '/' = '-'): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);

  return match
    ? [match[3], match[2], match[1]].join(separator)
    : value;
}

async function embedSignature(
  document: PDFDocument,
  image: InvoicePrintData['signatureImage'],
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

  // WebP: pdf-lib cannot embed it. The bill is drawn without the image.
  return null;
}

export async function renderInvoicePdf(
  data: InvoicePrintData,
): Promise<Uint8Array> {
  const document = await PDFDocument.create();

  document.setTitle(`Invoice ${data.invoiceNoDisplay}`.trim());
  document.setProducer('Moraya Land Surveyors');

  const fonts: BillFonts = {
    sans: await document.embedFont(StandardFonts.Helvetica),
    sansBold: await document.embedFont(StandardFonts.HelveticaBold),
    serif: await document.embedFont(StandardFonts.TimesRoman),
    serifBold: await document.embedFont(StandardFonts.TimesRomanBold),
    serifBoldItalic: await document.embedFont(StandardFonts.TimesRomanBoldItalic),
  };

  let logo: PDFImage | null = null;

  try {
    logo = await document.embedPng(logoPngBytes());
  } catch {
    logo = null;
  }

  const signature = await embedSignature(document, data.signatureImage);

  const pages: PDFPage[] = [];
  const right = LEFT + CONTENT_WIDTH;
  const columnX: number[] = [];
  let runningX = LEFT;

  for (const width of COLUMN_WIDTHS) {
    columnX.push(runningX);
    runningX += width;
  }

  const colX = (index: number): number => columnX[index] ?? LEFT;
  const colW = (index: number): number => COLUMN_WIDTHS[index] ?? 0;
  /** H:J of the sheet = Unit, Rate, Amount. */
  const rightBlockX = colX(3);

  let page = document.addPage(PageSizes.A4);
  pages.push(page);
  let cursor = 0;

  const bottomLimit = (): number => page.getHeight() - BOTTOM_MARGIN;

  const newPage = (): void => {
    page = document.addPage(PageSizes.A4);
    pages.push(page);
    cursor = 40;
  };

  /** Starts a new page when `height` does not fit. Returns true when it did. */
  const ensureSpace = (height: number): boolean => {
    if (cursor + height > bottomLimit()) {
      newPage();

      return true;
    }

    return false;
  };

  // ---- Letterhead (rows 2-6) ----
  const logoHeight = 46;

  if (logo) {
    page.drawImage(logo, {
      x: LEFT,
      y: page.getHeight() - 28 - logoHeight,
      width: (logoHeight * LOGO_WIDTH) / LOGO_HEIGHT,
      height: logoHeight,
    });
  }

  const companyName = (data.company.name || 'MORAYA LAND SURVEYORS').toUpperCase();

  drawCenteredIn(page, companyName, LEFT, right, 30, 22, fonts.serifBold, PINK);
  cursor = 62;

  const centeredLines = (
    text: string,
    size: number,
    font: PDFFont,
    color = BLACK,
  ): void => {
    for (const line of wrapText(text, font, size, CONTENT_WIDTH)) {
      drawCenteredIn(page, line, LEFT, right, cursor, size, font, color);
      cursor += size + 3;
    }
  };

  if (data.company.servicesLine) {
    centeredLines(data.company.servicesLine, 12, fonts.serifBold);
  }

  if (data.company.address) {
    centeredLines(data.company.address, 12, fonts.serif, BLUE);
  }

  const mobiles = data.company.mobiles.filter((mobile) => mobile.trim());

  if (mobiles.length > 0) {
    centeredLines(`Mobile :- ${mobiles.join(' - ')}`, 12, fonts.serif, BLUE);
  }

  const taxLine = [
    data.company.pan ? `PAN No. : ${data.company.pan}` : '',
    data.company.gstin ? `GSTIN : ${data.company.gstin}` : '',
  ]
    .filter(Boolean)
    .join('     ');

  if (taxLine) {
    centeredLines(taxLine, 12, fonts.serif, BLUE);
  }

  cursor += 3;
  hLine(page, LEFT, right, cursor, THICK);
  cursor += THICK + 30; // rows 7-10 of the sheet are empty

  // ---- INVOICE box (row 11) ----
  const titleHeight = 24;

  strokeBox(page, LEFT, cursor, CONTENT_WIDTH, titleHeight, MEDIUM);
  drawCenteredIn(page, 'INVOICE', LEFT, right, cursor + 5, 14, fonts.serifBold);

  const statusTag =
    data.status === 'DRAFT' ? 'DRAFT' : data.status === 'CANCELLED' ? 'CANCELLED' : '';

  if (statusTag) {
    const tagWidth = fonts.sansBold.widthOfTextAtSize(statusTag, 9) + 10;

    strokeBox(page, right - tagWidth - 8, cursor + 5, tagWidth, 14, THIN);
    drawCenteredIn(
      page,
      statusTag,
      right - tagWidth - 8,
      right - 8,
      cursor + 8,
      9,
      fonts.sansBold,
    );
  }

  cursor += titleHeight;

  // ---- To / Site / Bill no / Date (rows 12-13) ----
  const valueX = colX(1);
  const valueWidth = colW(1) + colW(2) - 10;
  const detailLine = 16;
  const toLines = wrapText(data.clientName || '-', fonts.sansBold, 12, valueWidth);
  const siteLines = wrapText(data.siteLine || '-', fonts.sansBold, 12, valueWidth);
  const detailsHeight =
    Math.max(toLines.length, 1) * detailLine +
    Math.max(siteLines.length, 1) * detailLine +
    6;
  const detailsTop = cursor;

  strokeBox(page, LEFT, detailsTop, CONTENT_WIDTH, detailsHeight, MEDIUM);

  let detailY = detailsTop + 3;

  drawText(page, 'To:', LEFT + 4, detailY, 12, fonts.sansBold);
  toLines.forEach((line, index) => {
    drawText(page, line, valueX, detailY + index * detailLine, 12, fonts.sansBold);
  });
  drawCenteredIn(
    page,
    `BILL NO: ${data.invoiceNoDisplay}`,
    rightBlockX,
    right,
    detailY + 1,
    11,
    fonts.serifBold,
  );
  detailY += Math.max(toLines.length, 1) * detailLine;

  drawText(page, 'Site:', LEFT + 4, detailY, 12, fonts.sansBold);
  siteLines.forEach((line, index) => {
    drawText(page, line, valueX, detailY + index * detailLine, 12, fonts.sansBold);
  });
  drawCenteredIn(
    page,
    `Date-${formatBillDate(data.invoiceDate)}`,
    rightBlockX,
    right,
    detailY,
    12,
    fonts.serifBold,
  );

  cursor = detailsTop + detailsHeight;

  // ---- Items table (rows 14-15) ----
  const headerHeight = 22;
  const headers = ['Sr. No.', 'Work Description', 'Qty', 'Unit', 'Rate', 'Amount'];

  const drawTableHeader = (): void => {
    strokeBox(page, LEFT, cursor, CONTENT_WIDTH, headerHeight, MEDIUM);

    headers.forEach((header, index) => {
      if (index > 0) {
        vLine(page, colX(index), cursor, cursor + headerHeight, THIN);
      }

      drawCenteredIn(
        page,
        header,
        colX(index),
        colX(index) + colW(index),
        cursor + 5,
        11,
        fonts.sans,
      );
    });

    cursor += headerHeight;
  };

  drawTableHeader();

  const itemLineHeight = 14;

  for (const item of data.items) {
    const descriptionLines = wrapText(
      item.description,
      fonts.sans,
      11,
      colW(1) - 10,
    );
    const rowHeight = Math.max(
      ITEM_MIN_HEIGHT,
      descriptionLines.length * itemLineHeight + 12,
    );

    if (ensureSpace(rowHeight)) {
      drawTableHeader();
    }

    strokeBox(page, LEFT, cursor, CONTENT_WIDTH, rowHeight, MEDIUM);

    for (let index = 1; index < COLUMN_WIDTHS.length; index += 1) {
      vLine(page, colX(index), cursor, cursor + rowHeight, THIN);
    }

    const middleTop = cursor + (rowHeight - 11) / 2;
    const cellValues: [number, string][] = [
      [0, String(item.lineNo)],
      [2, String(item.quantity)],
      [3, item.unit],
      [4, formatBillAmount(item.ratePaise)],
      [5, formatBillAmount(item.amountPaise)],
    ];

    for (const [index, value] of cellValues) {
      drawCenteredIn(
        page,
        truncateText(value, fonts.sans, 11, colW(index) - 8),
        colX(index),
        colX(index) + colW(index),
        middleTop,
        11,
        fonts.sans,
      );
    }

    const blockTop = cursor + (rowHeight - descriptionLines.length * itemLineHeight) / 2;

    descriptionLines.forEach((line, lineIndex) => {
      drawCenteredIn(
        page,
        line,
        colX(1),
        colX(1) + colW(1),
        blockTop + lineIndex * itemLineHeight + 1,
        11,
        fonts.sans,
      );
    });

    cursor += rowHeight;
  }

  // ---- Total Amount (row 16: H:I merged label, J amount) ----
  const totalHeight = 22;

  ensureSpace(totalHeight + 30);

  const totalLabelWidth = colW(3) + colW(4);

  strokeBox(page, rightBlockX, cursor, totalLabelWidth, totalHeight, MEDIUM);
  strokeBox(page, colX(5), cursor, colW(5), totalHeight, MEDIUM);
  drawCenteredIn(
    page,
    'Total Amount',
    rightBlockX,
    rightBlockX + totalLabelWidth,
    cursor + 5,
    11,
    fonts.sans,
  );
  drawCenteredIn(
    page,
    formatBillAmount(data.totalPaise),
    colX(5),
    colX(5) + colW(5),
    cursor + 5,
    11,
    fonts.sans,
  );
  cursor += totalHeight + 8;

  // ---- Amount in words (row 17) ----
  const wordLines = wrapText(
    `Amount in words ${(data.amountInWords || '').toUpperCase()}`,
    fonts.sans,
    11,
    CONTENT_WIDTH,
  );

  ensureSpace(wordLines.length * 14);

  for (const line of wordLines) {
    drawText(page, line, LEFT, cursor, 11, fonts.sans);
    cursor += 14;
  }

  // ---- Signature (rows 21-25): label, then the image below it ----
  const signatureBoxHeight = 56;

  cursor += 30;
  ensureSpace(16 + signatureBoxHeight + 6);

  const signLabel = (data.signatoryLabel.trim() || companyName).toUpperCase();

  drawText(page, signLabel, rightBlockX, cursor, 11, fonts.sans);
  cursor += 18;

  if (signature) {
    const maxWidth = right - rightBlockX - 5;
    const scale = Math.min(
      maxWidth / signature.width,
      signatureBoxHeight / signature.height,
    );
    const drawWidth = signature.width * scale;
    const drawHeight = signature.height * scale;

    page.drawImage(signature, {
      x: rightBlockX,
      y: page.getHeight() - cursor - drawHeight,
      width: drawWidth,
      height: drawHeight,
    });
  }

  cursor += signatureBoxHeight + 6;

  // ---- Bank details (rows 26-31) ----
  const bankLineHeight = 15;
  const bankIndent = 40;
  const bankLines: { text: string; indent: number }[] = [
    { text: 'BANK DETAILS', indent: 0 },
  ];

  if (data.bank.bankName) {
    wrapText(`BANK NAME :- ${data.bank.bankName}`, fonts.serif, 11, CONTENT_WIDTH - bankIndent)
      .forEach((text, index) => {
        bankLines.push({ text, indent: index === 0 ? 0 : bankIndent });
      });
  }

  if (data.bank.accountHolder) {
    bankLines.push({
      text: `BANK HOLDER NAME:-${data.bank.accountHolder}`,
      indent: 0,
    });
  }

  const accountLine = [
    data.bank.accountNumber ? `A/C NO. :- ${data.bank.accountNumber}` : '',
    data.bank.ifsc ? `IFSC CODE :- ${data.bank.ifsc}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  if (accountLine) {
    bankLines.push({ text: accountLine, indent: 0 });
  }

  if (data.bank.branch) {
    bankLines.push({ text: `BRANCH :- ${data.bank.branch}`, indent: 0 });
  }

  if (data.bank.upiId) {
    bankLines.push({ text: `UPI ID :- ${data.bank.upiId}`, indent: 0 });
  }

  ensureSpace(bankLines.length * bankLineHeight + 4);

  for (const line of bankLines) {
    drawText(page, line.text, LEFT + line.indent, cursor, 11, fonts.serif);
    cursor += bankLineHeight;
  }

  // ---- Footer (rows 36-38) ----
  const noteLines = data.contactNote
    ? wrapText(data.contactNote, fonts.serifBold, 11, CONTENT_WIDTH)
    : [];

  cursor += 36;
  ensureSpace(THICK + 6 + noteLines.length * 14 + (data.company.email ? 16 : 0));

  hLine(page, LEFT, right, cursor, THICK, NAVY);
  cursor += THICK + 3;

  for (const line of noteLines) {
    drawText(page, line, LEFT, cursor, 11, fonts.serifBold, NAVY);
    cursor += 14;
  }

  if (data.company.email) {
    drawCenteredIn(
      page,
      `Email Id-     ${data.company.email}`,
      LEFT,
      right,
      cursor,
      11,
      fonts.serifBoldItalic,
      NAVY,
    );
    cursor += 16;
  }

  // ---- Page numbers (only when there is more than one page) ----
  if (pages.length > 1) {
    pages.forEach((invoicePage, index) => {
      drawRightAt(
        invoicePage,
        `Page ${index + 1} of ${pages.length}`,
        right,
        invoicePage.getHeight() - 30,
        7,
        fonts.sans,
        GREY,
      );
    });
  }

  return document.save();
}
