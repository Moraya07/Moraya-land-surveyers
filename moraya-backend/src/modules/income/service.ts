
import type { SupabaseClient } from '@supabase/supabase-js';
import type { IncomeStatus, AuthContext } from '../../types/env';
import { AppError } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import { formatInr } from '../../lib/money';
import { todayIST } from '../../lib/dates';
import { runBulk, type BulkResult } from '../../lib/bulk';
import type {
  CreateIncomeBody,
  IncomeListQuery,
  UpdateIncomeBody,
} from './schemas';
import {
  cancelIncomeRow,
  getIncomeRowById,
  getIncomeSite,
  getNextIncomeNumber,
  insertIncomeRow,
  listIncomeRows,
  toIncomeListItem,
  updateIncomeRow,
  type IncomeListItem,
  type IncomeListResult,
} from './repo';

export function normalizeIncomeAmounts(input: {
  status: IncomeStatus;
  amountPaise: number;
  receivedPaise?: number | null;
}): {
  amountPaise: number;
  receivedPaise: number;
} {
  if (input.status === 'PENDING') {
    return {
      amountPaise: input.amountPaise,
      receivedPaise: 0,
    };
  }

  if (input.status === 'RECEIVED') {
    return {
      amountPaise: input.amountPaise,
      receivedPaise: input.amountPaise,
    };
  }

  if (input.status === 'PARTIALLY_RECEIVED') {
    const receivedPaise = input.receivedPaise ?? 0;

    if (
      receivedPaise <= 0 ||
      receivedPaise >= input.amountPaise
    ) {
      throw AppError.validation({
        receivedPaise: [
          'Received amount must be more than 0 and less than the total.',
        ],
      });
    }

    return {
      amountPaise: input.amountPaise,
      receivedPaise,
    };
  }

  throw AppError.validation({
    status: ['Use the cancel action instead.'],
  });
}

function assertIncomeDateAllowed(
  incomeDate: string,
  status: IncomeStatus,
): void {
  if (
    (status === 'RECEIVED' || status === 'PARTIALLY_RECEIVED') &&
    incomeDate > todayIST()
  ) {
    throw AppError.validation({
      incomeDate: ['Income date cannot be in the future.'],
    });
  }
}

export async function getIncomes(
  db: SupabaseClient,
  query: IncomeListQuery,
): Promise<IncomeListResult> {
  return listIncomeRows(db, query);
}

export async function getIncome(
  db: SupabaseClient,
  id: string,
): Promise<IncomeListItem> {
  const income = await getIncomeRowById(db, id);

  if (!income) {
    throw AppError.notFound('Income');
  }

  return toIncomeListItem(income);
}

export async function createIncome(
  db: SupabaseClient,
  auth: AuthContext,
  input: CreateIncomeBody,
): Promise<IncomeListItem> {
  const site = await getIncomeSite(db, input.siteId);

  if (!site) {
    throw AppError.notFound('Site');
  }

  const normalized = normalizeIncomeAmounts({
    status: input.status,
    amountPaise: input.amountPaise,
    receivedPaise: input.receivedPaise,
  });

  assertIncomeDateAllowed(input.incomeDate, input.status);

  const currentYear = Number(todayIST().slice(0, 4));
  const incomeNo = await getNextIncomeNumber(db, currentYear);

  const income = await insertIncomeRow(db, {
    incomeNo,
    siteId: input.siteId,
    incomeDate: input.incomeDate,
    amountPaise: normalized.amountPaise,
    receivedPaise: normalized.receivedPaise,
    status: input.status,
    reference: input.reference ?? null,
    remarks: input.remarks ?? null,
    createdBy: auth.employeeId,
  });

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'INCOME_CREATED',
    entityType: 'INCOME',
    entityId: income.id,
    summary: `${auth.name} recorded Site Income ${income.incomeNo} for ${income.siteName}`,
    newValue: {
      incomeNo: income.incomeNo,
      siteId: income.siteId,
      incomeDate: income.incomeDate,
      amountPaise: income.amountPaise,
      receivedPaise: income.receivedPaise,
      status: income.status,
    },
  });

  return toIncomeListItem(income);
}

export async function updateIncome(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
  input: UpdateIncomeBody,
): Promise<IncomeListItem> {
  const existing = await getIncomeRowById(db, id);

  if (!existing) {
    throw AppError.notFound('Income');
  }

  if (existing.invoiceId) {
    throw AppError.conflict(
      'This income comes from an invoice payment. Cancel the payment from the invoice instead.',
      'LOCKED',
    );
  }

  if (existing.status === 'CANCELLED') {
    throw AppError.conflict(
      'Cancelled income records cannot be changed.',
      'LOCKED',
    );
  }

  const incomeDate = input.incomeDate ?? existing.incomeDate;
  const amountPaise = input.amountPaise ?? existing.amountPaise;
  const status = input.status ?? existing.status;

  const receivedInput =
    input.receivedPaise !== undefined
      ? input.receivedPaise
      : existing.receivedPaise;

  const normalized = normalizeIncomeAmounts({
    status,
    amountPaise,
    receivedPaise: receivedInput,
  });

  assertIncomeDateAllowed(incomeDate, status);

  // Marking received, partly received or back to pending needs no reason.
  // A reason is only needed when the total amount itself is changed.
  if (normalized.amountPaise !== existing.amountPaise && !input.reason) {
    throw AppError.validation({
      reason: ['A reason is required when changing the income amount.'],
    });
  }

  const updated = await updateIncomeRow(db, id, {
    incomeDate,
    amountPaise: normalized.amountPaise,
    receivedPaise: normalized.receivedPaise,
    status,
    reference: input.reference,
    remarks: input.remarks,
  });

  if (!updated) {
    const current = await getIncomeRowById(db, id);

    if (!current) {
      throw AppError.notFound('Income');
    }

    if (current.invoiceId) {
      throw AppError.conflict(
        'This income comes from an invoice payment. Cancel the payment from the invoice instead.',
        'LOCKED',
      );
    }

    throw AppError.conflict(
      'Cancelled income records cannot be changed.',
      'LOCKED',
    );
  }

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'INCOME_UPDATED',
    entityType: 'INCOME',
    entityId: id,
    summary: `Admin changed Site Income: ${existing.siteName}, ${formatInr(existing.amountPaise)} to ${formatInr(updated.amountPaise)}`,
    oldValue: {
      incomeDate: existing.incomeDate,
      amountPaise: existing.amountPaise,
      receivedPaise: existing.receivedPaise,
      status: existing.status,
      reference: existing.reference,
      remarks: existing.remarks,
    },
    newValue: {
      incomeDate: updated.incomeDate,
      amountPaise: updated.amountPaise,
      receivedPaise: updated.receivedPaise,
      status: updated.status,
      reference: updated.reference,
      remarks: updated.remarks,
    },
    reason: input.reason ?? null,
  });

  return toIncomeListItem(updated);
}

/**
 * Marks many pending or partly received incomes as received. Each row goes
 * through updateIncome, so the amounts, the invoice lock and the audit entry
 * are the same as for a single edit.
 */
export async function bulkReceiveIncomes(
  db: SupabaseClient,
  auth: AuthContext,
  ids: readonly string[],
  incomeDate: string,
  reason?: string,
): Promise<BulkResult> {
  // The date is shared by all rows, so a bad one fails the whole request.
  assertIncomeDateAllowed(incomeDate, 'RECEIVED');

  return runBulk(ids, async (id) => {
    const existing = await getIncomeRowById(db, id);

    if (!existing) {
      throw AppError.notFound('Income');
    }

    if (existing.status === 'RECEIVED') {
      throw AppError.conflict(
        'This income is already received.',
        'INVALID_STATE',
      );
    }

    if (existing.status === 'CANCELLED') {
      throw AppError.conflict(
        'This income record is cancelled.',
        'INVALID_STATE',
      );
    }

    await updateIncome(db, auth, id, {
      status: 'RECEIVED',
      incomeDate,
      ...(reason ? { reason } : {}),
    });
  });
}

export async function cancelIncome(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
  reason: string,
): Promise<IncomeListItem> {
  const existing = await getIncomeRowById(db, id);

  if (!existing) {
    throw AppError.notFound('Income');
  }

  if (existing.invoiceId) {
    throw AppError.conflict(
      'This income comes from an invoice payment. Cancel the payment from the invoice instead.',
      'LOCKED',
    );
  }

  if (existing.status === 'CANCELLED') {
    throw AppError.conflict(
      'This income has already been cancelled.',
      'INVALID_STATE',
    );
  }

  const cancelled = await cancelIncomeRow(db, id, reason);

  if (!cancelled) {
    const current = await getIncomeRowById(db, id);

    if (!current) {
      throw AppError.notFound('Income');
    }

    if (current.invoiceId) {
      throw AppError.conflict(
        'This income comes from an invoice payment. Cancel the payment from the invoice instead.',
        'LOCKED',
      );
    }

    throw AppError.conflict(
      'This income has already been cancelled.',
      'INVALID_STATE',
    );
  }

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'INCOME_CANCELLED',
    entityType: 'INCOME',
    entityId: id,
    summary: `${auth.name} cancelled Site Income ${cancelled.incomeNo} for ${cancelled.siteName}`,
    oldValue: {
      status: existing.status,
      amountPaise: existing.amountPaise,
      receivedPaise: existing.receivedPaise,
    },
    newValue: {
      status: cancelled.status,
      amountPaise: cancelled.amountPaise,
      receivedPaise: cancelled.receivedPaise,
    },
    reason,
  });

  return toIncomeListItem(cancelled);
}
