import type { SupabaseClient } from '@supabase/supabase-js';
import type { InvoiceStatus, PaymentMode } from '../../types/env';
import { AppError, fromSupabaseError } from '../../lib/errors';

interface InvoicePaymentContext {
  id: string;
  status: InvoiceStatus;
  totalPaise: number;
  paidPaise: number;
  invoiceNo: string | null;
}

interface PaymentRow {
  id: string;
  invoiceId: string;
  paymentDate: string;
  amountPaise: number;
  mode: PaymentMode;
  reference: string | null;
  status: 'ACTIVE' | 'CANCELLED';
  incomeId: string;
  cancelReason: string | null;
  createdAt: string;
}

export interface PaymentDto {
  id: string;
  paymentDate: string;
  amountPaise: number;
  mode: PaymentMode;
  reference: string | null;
  status: 'ACTIVE' | 'CANCELLED';
  incomeId: string;
  incomeNo: string | null;
  cancelReason: string | null;
  createdAt: string;
}

export interface InvoicePaymentSummary {
  id: string;
  status: InvoiceStatus;
  paidPaise: number;
  outstandingPaise: number;
}

type DbRow = Record<string, unknown>;

function asRow(value: unknown): DbRow {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw AppError.internal();
  }

  return value as DbRow;
}

function asString(value: unknown): string {
  if (typeof value !== 'string') {
    throw AppError.internal();
  }

  return value;
}

function asNumber(value: unknown): number {
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number(value)
        : Number.NaN;

  if (!Number.isFinite(parsed)) {
    throw AppError.internal();
  }

  return parsed;
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function mapInvoiceContext(rowValue: unknown): InvoicePaymentContext {
  const row = asRow(rowValue);

  return {
    id: asString(row.id),
    status: asString(row.status) as InvoiceStatus,
    totalPaise: asNumber(row.total_paise),
    paidPaise: asNumber(row.paid_paise),
    invoiceNo: asNullableString(row.invoice_no),
  };
}

function mapPaymentRow(rowValue: unknown): PaymentRow {
  const row = asRow(rowValue);

  return {
    id: asString(row.id),
    invoiceId: asString(row.invoice_id),
    paymentDate: asString(row.payment_date),
    amountPaise: asNumber(row.amount_paise),
    mode: asString(row.mode) as PaymentMode,
    reference: asNullableString(row.reference),
    status: asString(row.status) as 'ACTIVE' | 'CANCELLED',
    incomeId: asString(row.income_id),
    cancelReason: asNullableString(row.cancel_reason),
    createdAt: asString(row.created_at),
  };
}

function mapPaymentDto(
  payment: PaymentRow,
  incomeNo: string | null,
): PaymentDto {
  return {
    id: payment.id,
    paymentDate: payment.paymentDate,
    amountPaise: payment.amountPaise,
    mode: payment.mode,
    reference: payment.reference,
    status: payment.status,
    incomeId: payment.incomeId,
    incomeNo,
    cancelReason: payment.cancelReason,
    createdAt: payment.createdAt,
  };
}

async function getIncomeNumbers(
  db: SupabaseClient,
  incomeIds: string[],
): Promise<Map<string, string>> {
  if (incomeIds.length === 0) {
    return new Map();
  }

  const { data, error } = await db
    .from('site_income')
    .select('id, income_no')
    .in('id', incomeIds);

  if (error) {
    throw fromSupabaseError(error);
  }

  const result = new Map<string, string>();

  for (const item of (data ?? []) as unknown[]) {
    const row = asRow(item);
    result.set(
      asString(row.id),
      asString(row.income_no),
    );
  }

  return result;
}

export async function getInvoicePaymentContext(
  db: SupabaseClient,
  invoiceId: string,
): Promise<InvoicePaymentContext> {
  const { data, error } = await db
    .from('invoices')
    .select('id, invoice_no, status, total_paise, paid_paise')
    .eq('id', invoiceId)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    throw AppError.notFound('Invoice');
  }

  return mapInvoiceContext(data);
}

export async function getInvoicePaymentRows(
  db: SupabaseClient,
  invoiceId: string,
): Promise<PaymentDto[]> {
  const { data, error } = await db
    .from('invoice_payments')
    .select(
      'id, invoice_id, payment_date, amount_paise, mode, reference, status, income_id, cancel_reason, created_at',
    )
    .eq('invoice_id', invoiceId)
    .order('created_at', { ascending: false });

  if (error) {
    throw fromSupabaseError(error);
  }

  const rows = ((data ?? []) as unknown[]).map(mapPaymentRow);
  const incomeIds = [...new Set(rows.map((row) => row.incomeId))];
  const incomeNumbers = await getIncomeNumbers(db, incomeIds);

  return rows.map((row) =>
    mapPaymentDto(row, incomeNumbers.get(row.incomeId) ?? null),
  );
}

export async function getInvoicePaymentById(
  db: SupabaseClient,
  invoiceId: string,
  paymentId: string,
): Promise<PaymentDto> {
  const { data, error } = await db
    .from('invoice_payments')
    .select(
      'id, invoice_id, payment_date, amount_paise, mode, reference, status, income_id, cancel_reason, created_at',
    )
    .eq('id', paymentId)
    .eq('invoice_id', invoiceId)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    throw AppError.conflict(
      'Payment does not belong to this invoice.',
      'INVALID_STATE',
    );
  }

  const payment = mapPaymentRow(data);
  const incomeNumbers = await getIncomeNumbers(db, [payment.incomeId]);

  return mapPaymentDto(
    payment,
    incomeNumbers.get(payment.incomeId) ?? null,
  );
}

export async function getInvoicePaymentSummary(
  db: SupabaseClient,
  invoiceId: string,
): Promise<InvoicePaymentSummary> {
  const invoice = await getInvoicePaymentContext(db, invoiceId);

  return {
    id: invoice.id,
    status: invoice.status,
    paidPaise: invoice.paidPaise,
    outstandingPaise:
      invoice.status === 'CANCELLED'
        ? 0
        : invoice.totalPaise - invoice.paidPaise,
  };
}