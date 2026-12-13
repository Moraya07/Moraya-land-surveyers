import type { ReportResult } from '../reports/core';

import type { InvoicePrintData } from './pdf';
import { formatDateText } from './reportFormat';
import { renderReportXlsx } from './xlsx';

/**
 * Invoice -> Excel.
 *
 * This is NOT a second Excel renderer. It turns the same InvoicePrintData the
 * PDF uses into the report shape and hands it to renderReportXlsx, so the
 * invoice Excel always has the same letterhead, table, total, bank block,
 * signature and footer as the bill layout (INVOICE MS 25 sheet).
 *
 * Same numbers as the PDF: every figure comes from InvoicePrintData, the total
 * is the invoice's own total (never re-added), and money stays in paise until
 * the renderer writes real numeric cells.
 */

const BILL_COLUMNS: ReportResult['columns'] = [
  { key: 'srNo', label: 'Sr. No.', align: 'center', type: 'number' },
  { key: 'description', label: 'Work Description', align: 'left', type: 'text' },
  { key: 'qty', label: 'Qty', align: 'center', type: 'number' },
  { key: 'unit', label: 'Unit', align: 'center', type: 'text' },
  { key: 'ratePaise', label: 'Rate', align: 'right', type: 'money' },
  { key: 'amountPaise', label: 'Amount', align: 'right', type: 'money' },
];

function invoiceTitle(status: string): string {
  if (status === 'DRAFT') return 'INVOICE - DRAFT';
  if (status === 'CANCELLED') return 'INVOICE - CANCELLED';

  return 'INVOICE';
}

/** Invoice date at the start of that day in India, so the sheet shows the invoice date. */
function invoiceStamp(invoiceDate: string): string {
  const stamp = new Date(`${invoiceDate}T00:00:00+05:30`);

  return Number.isNaN(stamp.getTime())
    ? new Date().toISOString()
    : stamp.toISOString();
}

export function invoiceToReport(data: InvoicePrintData): ReportResult {
  const rows: ReportResult['rows'] = data.items.map((item) => ({
    srNo: item.lineNo,
    description: item.description,
    qty: item.quantity,
    unit: item.unit,
    ratePaise: item.ratePaise,
    amountPaise: item.amountPaise,
  }));

  const notes: string[] = [];

  if (data.amountInWords.trim()) {
    notes.push(`Amount in words: ${data.amountInWords.trim()}`);
  }

  if (data.visitDates.length > 0) {
    notes.push(
      `Visit dates: ${data.visitDates.map(formatDateText).join(', ')}`,
    );
  }

  const official = data.status !== 'DRAFT' && data.status !== 'CANCELLED';

  return {
    reportKey: 'invoice',
    title: invoiceTitle(data.status),
    generatedAt: invoiceStamp(data.invoiceDate),
    official,
    period: {
      from: data.invoiceDate,
      to: data.invoiceDate,
      label: `Bill No. ${data.invoiceNoDisplay}   |   Date ${formatDateText(data.invoiceDate)}`,
    },
    filters: {},
    subject: {
      clientName: data.clientName,
      siteName: data.siteLine,
    },
    columns: BILL_COLUMNS,
    rows,
    // Only the invoice total. It is the stored total, same as the PDF.
    totals: { amountPaise: data.totalPaise },
    pending: null,
    notes,
    company: data.company,
    bank: data.bank,
    contactNote: data.contactNote,
    signatureImage: data.signatureImage ?? null,
  };
}

export function renderInvoiceXlsx(data: InvoicePrintData): Uint8Array {
  return renderReportXlsx(invoiceToReport(data));
}
