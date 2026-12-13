
import { Hono } from 'hono';
import { z } from 'zod';

import type { AppEnv, InvoiceStatus } from '../types/env';
import type { ReportContext } from '../reports/core';

import { AppError, fromSupabaseError } from '../lib/errors';
import { requirePermission } from '../middleware/rbac';
import {
  assertReportAccess,
  parseReportFilters,
} from '../reports/routes';
import { getReport } from '../reports/registry';
import { getSettings } from '../modules/settings/service';
import { loadSignatureImage, type SignatureImage } from '../modules/settings/signature';

import {
  renderInvoicePdf,
  renderReportPdf,
  type InvoicePrintData,
} from './pdf';
import { renderInvoiceXlsx } from './invoiceXlsx';
import { renderReportXlsx } from './xlsx';

const reportFormatSchema = z.enum(['pdf', 'xlsx']);
const invoiceFormatSchema = z.enum(['pdf', 'xlsx']);

/**
 * digital = the saved company signature is printed on the signature line.
 * manual  = the line is left blank so the person can sign by hand.
 */
const signatureModeSchema = z.enum(['digital', 'manual']);
type SignatureMode = z.infer<typeof signatureModeSchema>;
const invoiceIdSchema = z.string().uuid();

interface InvoiceExportSite {
  id: string;
  name: string;
  location: string;
}

interface InvoiceExportItem {
  line_no: number;
  description: string;
  quantity: number;
  unit: string;
  rate_paise: number;
  amount_paise: number;
}

interface InvoiceExportVisitDate {
  visit_date: string;
}

interface InvoiceExportRow {
  id: string;
  invoice_no: string | null;
  client_name: string;
  invoice_date: string;
  status: InvoiceStatus;
  total_paise: number;
  amount_in_words: string;
  site: InvoiceExportSite | null;
  items: InvoiceExportItem[] | null;
  visit_dates: InvoiceExportVisitDate[] | null;
}

function safeFilename(value: string): string {
  return value
    .replace(/[^A-Za-z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function attachmentHeaders(
  contentType: string,
  filename: string,
): Record<string, string> {
  return {
    'Content-Type': contentType,
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Cache-Control': 'no-store',
  };
}

function validateReportRequiredFilters(
  definition: {
    requiredFilters: ('employeeId' | 'siteId')[];
  },
  filters: ReturnType<typeof parseReportFilters>,
): void {
  const fieldErrors: Record<string, string[]> = {};

  for (const required of definition.requiredFilters) {
    if (!filters[required]) {
      fieldErrors[required] = [
        required === 'employeeId'
          ? 'Select an employee.'
          : 'Select a site.',
      ];
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw AppError.validation(fieldErrors);
  }
}

function parseReportFormat(value: string | undefined): 'pdf' | 'xlsx' {
  const parsed = reportFormatSchema.safeParse(value);

  if (!parsed.success) {
    throw AppError.validation({
      format: ['Format must be pdf or xlsx.'],
    });
  }

  return parsed.data;
}

function parseSignatureMode(value: string | undefined): SignatureMode {
  if (value === undefined || value === '') {
    return 'digital';
  }

  const parsed = signatureModeSchema.safeParse(value);

  if (!parsed.success) {
    throw AppError.validation({
      signature: ['Signature must be digital or manual.'],
    });
  }

  return parsed.data;
}

function parseInvoiceFormat(value: string | undefined): 'pdf' | 'xlsx' {
  const parsed = invoiceFormatSchema.safeParse(value);

  if (!parsed.success) {
    throw AppError.validation({
      format: ['Invoice export format must be pdf or xlsx.'],
    });
  }

  return parsed.data;
}

function parseInvoiceId(value: string): string {
  const parsed = invoiceIdSchema.safeParse(value);

  if (!parsed.success) {
    throw AppError.validation({
      id: ['A valid invoice ID is required.'],
    });
  }

  return parsed.data;
}

function invoicePrintData(
  row: InvoiceExportRow,
  settings: Awaited<ReturnType<typeof getSettings>>,
  signatureImage: SignatureImage | null,
): InvoicePrintData {
  if (!row.site) {
    throw AppError.internal();
  }

  const items = (row.items ?? [])
    .slice()
    .sort((a, b) => a.line_no - b.line_no)
    .map((item) => ({
      lineNo: Number(item.line_no),
      description: item.description,
      quantity: Number(item.quantity),
      unit: item.unit,
      ratePaise: Number(item.rate_paise),
      amountPaise: Number(item.amount_paise),
    }));

  const visitDates = (row.visit_dates ?? [])
    .map((item) => item.visit_date)
    .sort();

  return {
    company: {
      name: settings.company.name,
      servicesLine: settings.company.servicesLine,
      address: settings.company.address,
      mobiles: settings.company.mobiles,
      pan: settings.company.pan,
      email: settings.company.email,
      gstin: settings.company.gstin,
    },
    bank: {
      accountHolder: settings.bank.accountHolder,
      bankName: settings.bank.bankName,
      accountNumber: settings.bank.accountNumber,
      ifsc: settings.bank.ifsc,
      branch: settings.bank.branch,
      upiId: settings.bank.upiId,
    },
    invoiceNoDisplay: row.invoice_no ?? 'DRAFT',
    invoiceDate: row.invoice_date,
    clientName: row.client_name,
    siteLine: `${row.site.name}, ${row.site.location}`,
    items,
    totalPaise: Number(row.total_paise),
    amountInWords: row.amount_in_words,
    visitDates,
    contactNote: settings.invoice.contactNote,
    signatoryLabel: settings.invoice.signatoryLabel,
    signatureImage,
    status: row.status,
  };
}

export const exportRoutes = new Hono<AppEnv>();

exportRoutes.get(
  '/reports/:reportKey/export',
  async (c) => {
    const reportKey = c.req.param('reportKey');
    const definition = getReport(reportKey);

    if (!definition) {
      throw AppError.notFound('Report');
    }

    const auth = c.get('auth');

    assertReportAccess(auth, definition, 'export');

    const format = parseReportFormat(
      c.req.query('format'),
    );

    const signatureMode = parseSignatureMode(
      c.req.query('signature'),
    );

    const filters = parseReportFilters(c);

    validateReportRequiredFilters(definition, filters);

    const context: ReportContext = {
      db: c.get('db'),
      auth,
      filters,
      now: new Date(),
    };

    const built = await definition.build(context);
    const settings = await getSettings(c.get('db'));

    const result = {
      ...built,
      company: {
        name: settings.company.name,
        servicesLine: settings.company.servicesLine,
        address: settings.company.address,
        mobiles: settings.company.mobiles,
        pan: settings.company.pan,
        email: settings.company.email,
        gstin: settings.company.gstin,
      },
      bank: settings.bank,
      signature: settings.signature,
      contactNote: settings.invoice.contactNote,
      signatureImage:
        signatureMode === 'digital'
          ? await loadSignatureImage(c.get('db'))
          : null,
    };

    let bytes: Uint8Array;
    let contentType: string;
    let extension: string;

    try {
      if (format === 'pdf') {
        bytes = await renderReportPdf(result);

        contentType = 'application/pdf';
        extension = 'pdf';
      } else {
        bytes = renderReportXlsx(result);

        contentType =
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

        extension = 'xlsx';
      }
    } catch {
      throw AppError.internal();
    }

    const filename = safeFilename(
      `moraya-${reportKey}-${filters.from}_${filters.to}.${extension}`,
    );

    const responseBytes = new Uint8Array(bytes);

    return c.body(
      responseBytes,
      200,
      attachmentHeaders(contentType, filename),
    );
  },
);

exportRoutes.get(
  '/invoices/:id/export',
  requirePermission('billing_management'),
  async (c) => {
    const id = parseInvoiceId(c.req.param('id'));
    const format = parseInvoiceFormat(
      c.req.query('format'),
    );

    const signatureMode = parseSignatureMode(
      c.req.query('signature'),
    );

    const db = c.get('db');

    const [invoiceResult, settings] = await Promise.all([
      db
        .from('invoices')
        .select(
          'id,invoice_no,client_name,invoice_date,status,total_paise,amount_in_words,' +
          'site:sites!site_id!inner(id,name,location),' +
          'items:invoice_items(line_no,description,quantity,unit,rate_paise,amount_paise),' +
          'visit_dates:invoice_visit_dates(visit_date)',
        )
        .eq('id', id)
        .maybeSingle(),
      getSettings(db),
    ]);

    if (invoiceResult.error) {
      throw fromSupabaseError(invoiceResult.error);
    }

    if (!invoiceResult.data) {
      throw AppError.notFound('Invoice');
    }

    const row =
      invoiceResult.data as unknown as InvoiceExportRow;

    let bytes: Uint8Array;

    try {
      const data = invoicePrintData(
        row,
        settings,
        signatureMode === 'digital'
          ? await loadSignatureImage(c.get('db'))
          : null,
      );

      bytes =
        format === 'xlsx'
          ? renderInvoiceXlsx(data)
          : await renderInvoicePdf(data);
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      throw AppError.internal();
    }

    const invoiceFilename = row.invoice_no
      ? row.invoice_no.replace(/\//g, '-')
      : `draft-${row.id}`;

    const responseBytes = new Uint8Array(bytes);

    if (format === 'xlsx') {
      return c.body(
        responseBytes,
        200,
        attachmentHeaders(
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          safeFilename(`INVOICE-${invoiceFilename}.xlsx`),
        ),
      );
    }

    const filename = safeFilename(
      `moraya-invoice-${invoiceFilename}.pdf`,
    );

    return c.body(
      responseBytes,
      200,
      attachmentHeaders('application/pdf', filename),
    );
  },
);

