
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AuthContext,
  InvoiceStatus,
} from '../../types/env';

import { AppError, fromSupabaseError } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import { formatInr } from '../../lib/money';
import { todayIST } from '../../lib/dates';

import type {
  CancelInvoicePaymentBody,
  CreateInvoicePaymentBody,
} from './paymentsSchemas';

import {
  getInvoicePaymentById,
  getInvoicePaymentContext,
  getInvoicePaymentRows,
  getInvoicePaymentSummary,
  type InvoicePaymentSummary,
  type PaymentDto,
} from './paymentsRepo';

interface PaymentAllowedInvoice {
  status: InvoiceStatus;
  totalPaise: number;
  paidPaise: number;
}

interface RpcPaymentResult {
  payment: {
    id: string;
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value)
  ) {
    throw AppError.internal();
  }

  return value as Record<string, unknown>;
}

function getPaymentIdFromRpc(value: unknown): string {
  const result = asRecord(value);
  const payment = asRecord(result.payment);

  if (typeof payment.id !== 'string') {
    throw AppError.internal();
  }

  return payment.id;
}

function getInvoiceNumberFromRpc(value: unknown): string | null {
  const result = asRecord(value);
  const invoice = asRecord(result.invoice);

  return typeof invoice.invoice_no === 'string'
    ? invoice.invoice_no
    : null;
}

function getRpcPayment(value: unknown): RpcPaymentResult {
  const result = asRecord(value);
  const payment = asRecord(result.payment);

  if (typeof payment.id !== 'string') {
    throw AppError.internal();
  }

  return {
    payment: {
      id: payment.id,
    },
  };
}

/**
 * Pure invoice payment state validation.
 */
export function assertPaymentAllowed(
  invoice: PaymentAllowedInvoice,
  amountPaise: number,
): void {
  if (
    invoice.status !== 'ISSUED' &&
    invoice.status !== 'PARTIALLY_PAID'
  ) {
    throw AppError.conflict(
      'Payments can only be recorded on issued invoices.',
      'INVALID_STATE',
    );
  }

  const outstandingPaise =
    invoice.totalPaise - invoice.paidPaise;

  if (amountPaise > outstandingPaise) {
    throw AppError.validation({
      amountPaise: [
        'Payment is more than the outstanding amount.',
      ],
    });
  }
}

function assertPaymentDateAllowed(paymentDate: string): void {
  if (paymentDate > todayIST()) {
    throw AppError.validation({
      paymentDate: ['Payment date cannot be in the future.'],
    });
  }
}

function mapInvoiceSummary(
  summary: InvoicePaymentSummary,
): InvoicePaymentSummary {
  return {
    id: summary.id,
    status: summary.status,
    paidPaise: summary.paidPaise,
    outstandingPaise: summary.outstandingPaise,
  };
}

export async function getInvoicePayments(
  db: SupabaseClient,
  invoiceId: string,
): Promise<PaymentDto[]> {
  await getInvoicePaymentContext(db, invoiceId);

  return getInvoicePaymentRows(db, invoiceId);
}

export async function recordInvoicePayment(
  db: SupabaseClient,
  auth: AuthContext,
  invoiceId: string,
  input: CreateInvoicePaymentBody,
): Promise<{
  payment: PaymentDto;
  invoice: InvoicePaymentSummary;
}> {
  assertPaymentDateAllowed(input.paymentDate);

  const existingInvoice = await getInvoicePaymentContext(
    db,
    invoiceId,
  );

  assertPaymentAllowed(
    existingInvoice,
    input.amountPaise,
  );

  const { data, error } = await db.rpc(
    'record_invoice_payment',
    {
      p_invoice_id: invoiceId,
      p_actor_id: auth.employeeId,
      p_amount_paise: input.amountPaise,
      p_payment_date: input.paymentDate,
      p_mode: input.mode,
      p_reference: input.reference ?? null,
    },
  );

  if (error) {
    throw fromSupabaseError(error);
  }

  const rpcResult = getRpcPayment(data);
  const paymentId = getPaymentIdFromRpc(data);

  const [payment, invoice] = await Promise.all([
    getInvoicePaymentById(db, invoiceId, paymentId),
    getInvoicePaymentSummary(db, invoiceId),
  ]);

  const invoiceNo =
    getInvoiceNumberFromRpc(data) ??
    existingInvoice.invoiceNo ??
    'invoice';

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'PAYMENT_RECORDED',
    entityType: 'INVOICE_PAYMENT',
    entityId: rpcResult.payment.id,
    summary: `Admin recorded payment of ${formatInr(input.amountPaise)} on ${invoiceNo}`,
    newValue: {
      invoiceId,
      paymentId,
      amountPaise: input.amountPaise,
      paymentDate: input.paymentDate,
      mode: input.mode,
      status: 'ACTIVE',
      incomeId: payment.incomeId,
    },
  });

  return {
    payment,
    invoice: mapInvoiceSummary(invoice),
  };
}

export async function cancelInvoicePayment(
  db: SupabaseClient,
  auth: AuthContext,
  invoiceId: string,
  paymentId: string,
  input: CancelInvoicePaymentBody,
): Promise<{
  payment: PaymentDto;
  invoice: InvoicePaymentSummary;
}> {
  const existingPayment = await getInvoicePaymentById(
    db,
    invoiceId,
    paymentId,
  );

  if (existingPayment.status !== 'ACTIVE') {
    throw AppError.conflict(
      'Only active payments can be cancelled.',
      'INVALID_STATE',
    );
  }

  const { error } = await db.rpc(
    'cancel_invoice_payment',
    {
      p_payment_id: paymentId,
      p_actor_id: auth.employeeId,
      p_reason: input.reason,
    },
  );

  if (error) {
    throw fromSupabaseError(error);
  }

  const [payment, invoice] = await Promise.all([
    getInvoicePaymentById(db, invoiceId, paymentId),
    getInvoicePaymentSummary(db, invoiceId),
  ]);

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'PAYMENT_CANCELLED',
    entityType: 'INVOICE_PAYMENT',
    entityId: paymentId,
    summary: `Admin cancelled payment of ${formatInr(existingPayment.amountPaise)} on invoice`,
    oldValue: {
      status: 'ACTIVE',
      amountPaise: existingPayment.amountPaise,
    },
    newValue: {
      status: payment.status,
      amountPaise: payment.amountPaise,
      cancelReason: input.reason,
    },
    reason: input.reason,
  });

  return {
    payment,
    invoice: mapInvoiceSummary(invoice),
  };
}
