
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthContext, InvoiceStatus } from '../../types/env';
import { AppError } from '../../lib/errors';
import { writeAudit, formatAuditSummary } from '../../lib/audit';
import { amountInWords } from '../../lib/words';
import { mulQtyRate } from '../../lib/money';
import { todayIST } from '../../lib/dates';
import { runBulk, type BulkResult } from '../../lib/bulk';
import type {
  CreateInvoiceBody,
  InvoiceListQuery,
  UpdateInvoiceBody,
  VisitSuggestionQuery,
} from './schemas';
import { signatureInfoFromValue, type SignatureInfo } from '../settings/signature';
import {
  cancelInvoiceDraftOrUnpaid,
  deleteInvoiceChildren,
  deleteInvoiceRow,
  getInvoiceRowById,
  getInvoiceSite,
  getSettingsValues,
  getBilledVisitDates,
  getSiteVisits,
  insertInvoiceItems,
  insertInvoiceRow,
  insertInvoiceVisitDates,
  issueInvoice,
  listInvoiceRows,
  updateInvoiceDraftAtomic,
  type InvoiceDto,
  type InvoiceItem,
  type InvoiceListResult,
  type SiteVisit,
} from './repo';

export function computeInvoiceTotals(
  items: {
    description: string;
    quantity: number;
    unit: string;
    ratePaise: number;
  }[],
): {
  items: InvoiceItem[];
  totalPaise: number;
  amountInWords: string;
} {
  const mappedItems = items.map((item, index) => ({
    lineNo: index + 1,
    description: item.description,
    quantity: item.quantity,
    unit: item.unit,
    ratePaise: item.ratePaise,
    amountPaise: mulQtyRate(item.quantity, item.ratePaise),
  }));

  const totalPaise = mappedItems.reduce(
    (sum, item) => sum + item.amountPaise,
    0,
  );

  return {
    items: mappedItems,
    totalPaise,
    amountInWords: amountInWords(totalPaise),
  };
}

function assertInvoiceDateAllowed(invoiceDate: string): void {
  if (invoiceDate > todayIST()) {
    throw AppError.validation({
      invoiceDate: ['Invoice date cannot be in the future.'],
    });
  }
}

function assertPeriodRange(
  periodFrom: string | null,
  periodTo: string | null,
): void {
  if (periodFrom && periodTo && periodFrom > periodTo) {
    throw AppError.validation({
      periodTo: ['The periodTo must be on or after periodFrom.'],
    });
  }
}

function assertDraft(status: InvoiceStatus): void {
  if (status !== 'DRAFT') {
    throw AppError.conflict(
      'Issued invoices cannot be edited. Cancel and create a new one.',
      'LOCKED',
    );
  }
}

export async function getInvoices(
  db: SupabaseClient,
  query: InvoiceListQuery,
): Promise<InvoiceListResult> {
  return listInvoiceRows(db, query);
}

export async function getInvoice(
  db: SupabaseClient,
  id: string,
): Promise<InvoiceDto> {
  const invoice = await getInvoiceRowById(db, id);
  if (!invoice) throw AppError.notFound('Invoice');
  return invoice;
}

export async function getVisitSuggestion(
  db: SupabaseClient,
  query: VisitSuggestionQuery,
): Promise<VisitSuggestionResult> {
  const site = await getInvoiceSite(db, query.siteId);
  if (!site) throw AppError.notFound('Site');

  const [visits, billedDates] = await Promise.all([
    getSiteVisits(db, query.siteId, query.from, query.to),
    getBilledVisitDates(db, query.siteId, query.invoiceId),
  ]);

  const billed = new Set(billedDates);
  const unbilled = visits.filter((visit) => !billed.has(visit.date));
  const visitDates = unbilled.map((visit) => visit.date);

  return {
    siteId: query.siteId,
    from: query.from ?? null,
    to: query.to ?? null,
    // Dates to pre-load into the invoice: every visit not billed elsewhere.
    visitDates,
    quantity: visitDates.length,
    suggestedRatePaise: site.defaultRatePaise,
    // Detail behind the dates, including the ones skipped as already billed.
    visits,
    entryCount: unbilled.reduce((sum, visit) => sum + visit.entries, 0),
    alreadyBilledDates: visits
      .filter((visit) => billed.has(visit.date))
      .map((visit) => visit.date),
  };
}

export interface VisitSuggestionResult {
  siteId: string;
  from: string | null;
  to: string | null;
  visitDates: string[];
  quantity: number;
  suggestedRatePaise: number | null;
  visits: SiteVisit[];
  entryCount: number;
  alreadyBilledDates: string[];
}

export async function createInvoice(
  db: SupabaseClient,
  auth: AuthContext,
  input: CreateInvoiceBody,
): Promise<InvoiceDto> {
  assertInvoiceDateAllowed(input.invoiceDate);

  const periodFrom = input.periodFrom ?? null;
  const periodTo = input.periodTo ?? null;
  assertPeriodRange(periodFrom, periodTo);

  const site = await getInvoiceSite(db, input.siteId);
  if (!site) throw AppError.notFound('Site');

  const clientName = input.clientName ?? site.clientName;
  if (!clientName.trim()) {
    throw AppError.validation({
      clientName: ['Client name is required.'],
    });
  }

  const totals = computeInvoiceTotals(input.items);

  const invoiceId = await insertInvoiceRow(db, {
    siteId: input.siteId,
    clientName,
    invoiceDate: input.invoiceDate,
    periodFrom,
    periodTo,
    totalPaise: totals.totalPaise,
    amountInWords: totals.amountInWords,
    remarks: input.remarks ?? null,
    createdBy: auth.employeeId,
  });

  try {
    await insertInvoiceItems(db, invoiceId, totals.items);
    await insertInvoiceVisitDates(
      db,
      invoiceId,
      input.visitDates ?? [],
    );
  } catch (error) {
    try {
      await deleteInvoiceChildren(db, invoiceId);
      await deleteInvoiceRow(db, invoiceId);
    } catch {
      // Preserve the original insert failure.
    }
    throw error;
  }

  const invoice = await getInvoiceRowById(db, invoiceId);
  if (!invoice) throw AppError.internal();

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'INVOICE_CREATED',
    entityType: 'INVOICE',
    entityId: invoiceId,
    summary: formatAuditSummary({
      actorName: auth.name,
      verb: 'created invoice for',
      target: `${invoice.clientName} (${invoice.site.name})`,
    }),
    newValue: {
      clientName: invoice.clientName,
      siteId: invoice.site.id,
      invoiceDate: invoice.invoiceDate,
      totalPaise: invoice.totalPaise,
      itemCount: invoice.items.length,
    },
  });

  return invoice;
}

export async function updateInvoice(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
  input: UpdateInvoiceBody,
): Promise<InvoiceDto> {
  const existing = await getInvoiceRowById(db, id);
  if (!existing) throw AppError.notFound('Invoice');
  assertDraft(existing.status);

  const siteId = input.siteId ?? existing.site.id;
  const invoiceDate = input.invoiceDate ?? existing.invoiceDate;
  const periodFrom =
    input.periodFrom !== undefined
      ? input.periodFrom
      : existing.periodFrom;
  const periodTo =
    input.periodTo !== undefined
      ? input.periodTo
      : existing.periodTo;

  assertInvoiceDateAllowed(invoiceDate);
  assertPeriodRange(periodFrom, periodTo);

  const site = await getInvoiceSite(db, siteId);
  if (!site) throw AppError.notFound('Site');

  const clientName =
    input.clientName !== undefined
      ? input.clientName
      : siteId === existing.site.id
        ? existing.clientName
        : site.clientName;

  if (!clientName.trim()) {
    throw AppError.validation({
      clientName: ['Client name is required.'],
    });
  }

  const remarks =
    input.remarks !== undefined
      ? input.remarks
      : existing.remarks;

  const totals = input.items !== undefined
    ? computeInvoiceTotals(input.items)
    : {
        items: existing.items,
        totalPaise: existing.totalPaise,
        amountInWords: existing.amountInWords,
      };

  const replaceChildren =
    input.items !== undefined ||
    input.visitDates !== undefined;

  // One transaction: guarded header update + child replacement.
  // If the invoice stopped being a DRAFT, nothing is modified.
  const updated = await updateInvoiceDraftAtomic(db, id, {
    siteId,
    clientName,
    invoiceDate,
    periodFrom,
    periodTo,
    totalPaise: totals.totalPaise,
    amountInWords: totals.amountInWords,
    remarks,
    items: replaceChildren
      ? input.items !== undefined
        ? totals.items
        : existing.items
      : null,
    visitDates: replaceChildren
      ? input.visitDates !== undefined
        ? input.visitDates
        : existing.visitDates
      : null,
  });

  if (!updated) {
    const current = await getInvoiceRowById(db, id);
    if (!current) throw AppError.notFound('Invoice');
    assertDraft(current.status);
    throw AppError.conflict('The invoice could not be updated.');
  }

  const invoice = await getInvoiceRowById(db, id);
  if (!invoice) throw AppError.internal();

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'INVOICE_UPDATED',
    entityType: 'INVOICE',
    entityId: id,
    summary: formatAuditSummary({
      actorName: auth.name,
      verb: 'updated invoice for',
      target: `${invoice.clientName} (${invoice.site.name})`,
    }),
    oldValue: {
      clientName: existing.clientName,
      siteId: existing.site.id,
      invoiceDate: existing.invoiceDate,
      periodFrom: existing.periodFrom,
      periodTo: existing.periodTo,
      totalPaise: existing.totalPaise,
      remarks: existing.remarks,
      items: existing.items,
      visitDates: existing.visitDates,
    },
    newValue: {
      clientName: invoice.clientName,
      siteId: invoice.site.id,
      invoiceDate: invoice.invoiceDate,
      periodFrom: invoice.periodFrom,
      periodTo: invoice.periodTo,
      totalPaise: invoice.totalPaise,
      remarks: invoice.remarks,
      items: invoice.items,
      visitDates: invoice.visitDates,
    },
  });

  return invoice;
}

export async function issueInvoiceRecord(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
): Promise<InvoiceDto> {
  const existing = await getInvoiceRowById(db, id);
  if (!existing) throw AppError.notFound('Invoice');
  assertDraft(existing.status);

  if (existing.items.length === 0 || existing.totalPaise <= 0) {
    throw AppError.validation({
      items: [
        'An invoice must have at least one item and a total greater than zero.',
      ],
    });
  }

  await issueInvoice(db, id, auth.employeeId);

  const invoice = await getInvoiceRowById(db, id);
  if (!invoice) throw AppError.internal();

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'INVOICE_ISSUED',
    entityType: 'INVOICE',
    entityId: id,
    summary: formatAuditSummary({
      actorName: auth.name,
      verb: 'issued invoice for',
      target: `${invoice.clientName} (${invoice.invoiceNo ?? id})`,
    }),
    oldValue: {
      status: existing.status,
      invoiceNo: existing.invoiceNo,
    },
    newValue: {
      status: invoice.status,
      invoiceNo: invoice.invoiceNo,
      fy: invoice.fy,
      totalPaise: invoice.totalPaise,
    },
  });

  return invoice;
}

export async function cancelInvoice(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
  reason: string,
): Promise<InvoiceDto> {
  const existing = await getInvoiceRowById(db, id);
  if (!existing) throw AppError.notFound('Invoice');

  if (existing.status === 'CANCELLED') {
    throw AppError.conflict(
      'This invoice has already been cancelled.',
      'INVALID_STATE',
    );
  }

  if (
    existing.status !== 'DRAFT' &&
    existing.status !== 'ISSUED'
  ) {
    throw AppError.conflict(
      'Cancel the payments first.',
      'INVALID_STATE',
    );
  }

  if (existing.paidPaise !== 0) {
    throw AppError.conflict(
      'Cancel the payments first.',
      'INVALID_STATE',
    );
  }

  const cancelled = await cancelInvoiceDraftOrUnpaid(
    db,
    id,
    reason,
  );

  if (!cancelled) {
    const current = await getInvoiceRowById(db, id);
    if (!current) throw AppError.notFound('Invoice');

    if (current.paidPaise !== 0) {
      throw AppError.conflict(
        'Cancel the payments first.',
        'INVALID_STATE',
      );
    }

    throw AppError.conflict(
      'This invoice can no longer be cancelled.',
      'INVALID_STATE',
    );
  }

  const invoice = await getInvoiceRowById(db, id);
  if (!invoice) throw AppError.internal();

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'INVOICE_CANCELLED',
    entityType: 'INVOICE',
    entityId: id,
    summary: formatAuditSummary({
      actorName: auth.name,
      verb: 'cancelled invoice for',
      target: `${invoice.clientName} (${invoice.invoiceNo ?? 'DRAFT'})`,
    }),
    oldValue: {
      status: existing.status,
      invoiceNo: existing.invoiceNo,
      totalPaise: existing.totalPaise,
      paidPaise: existing.paidPaise,
    },
    newValue: {
      status: invoice.status,
      invoiceNo: invoice.invoiceNo,
      totalPaise: invoice.totalPaise,
      paidPaise: invoice.paidPaise,
    },
    reason,
  });

  return invoice;
}

/**
 * Issues many draft invoices. Each one goes through issueInvoiceRecord, so the
 * checks, the numbering (database function issue_invoice) and the audit entry
 * are the same as for a single issue. runBulk goes one row at a time in the
 * order of `ids`, so the numbers follow that order. A row that is not a draft
 * fails with a message and the rest carry on.
 */
export async function bulkIssueInvoices(
  db: SupabaseClient,
  auth: AuthContext,
  ids: readonly string[],
): Promise<BulkResult> {
  return runBulk(ids, (id) => issueInvoiceRecord(db, auth, id));
}

/**
 * Cancels many invoices with one reason. Each one goes through cancelInvoice
 * (draft or issued, nothing paid), so the rules and the audit entry are the
 * same as for a single cancel.
 */
export async function bulkCancelInvoices(
  db: SupabaseClient,
  auth: AuthContext,
  ids: readonly string[],
  reason: string,
): Promise<BulkResult> {
  return runBulk(ids, (id) => cancelInvoice(db, auth, id, reason));
}

function asObject(value: unknown): Record<string, unknown> {
  if (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  ) {
    return value as Record<string, unknown>;
  }
  return {};
}

function stringValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

export async function getInvoicePrintData(
  db: SupabaseClient,
  id: string,
): Promise<{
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
  invoice: InvoiceDto;
  billTo: string;
  siteLine: string;
  invoiceNoDisplay: string;
  contactNote: string;
  signatoryLabel: string;
  /** Signature image info; the image is read from GET /api/signature. null = none. */
  signature: SignatureInfo | null;
}> {
  const [invoice, settings] = await Promise.all([
    getInvoice(db, id),
    getSettingsValues(db),
  ]);

  const company = asObject(settings.company);
  const bank = asObject(settings.bank);
  const invoiceSettings = asObject(settings.invoice);

  return {
    company: {
      name: stringValue(company.name, 'MORAYA LAND SURVEYORS'),
      servicesLine: stringValue(company.servicesLine),
      address: stringValue(company.address),
      mobiles: stringArray(company.mobiles),
      pan: stringValue(company.pan),
      email: stringValue(company.email),
      gstin:
        typeof company.gstin === 'string'
          ? company.gstin
          : null,
    },
    bank: {
      accountHolder: stringValue(bank.accountHolder),
      bankName: stringValue(bank.bankName),
      accountNumber: stringValue(bank.accountNumber),
      ifsc: stringValue(bank.ifsc),
      branch: stringValue(bank.branch),
      upiId:
        typeof bank.upiId === 'string'
          ? bank.upiId
          : null,
    },
    invoice,
    billTo: invoice.clientName,
    siteLine: `${invoice.site.name}, ${invoice.site.location}`,
    invoiceNoDisplay: invoice.invoiceNo ?? 'DRAFT',
    contactNote: stringValue(invoiceSettings.contactNote),
    signatoryLabel: stringValue(invoiceSettings.signatoryLabel),
    signature: signatureInfoFromValue(settings.signature),
  };
}
