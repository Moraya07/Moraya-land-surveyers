
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthContext } from '../../types/env';
import { runBulk, type BulkResult } from '../../lib/bulk';
import { AppError } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import type { ExpenseListQuery } from './schemas';
import {
  getExpenseAuditRows,
  getExpenseRowById,
  listExpenseRows,
  toExpenseListItem,
  updateExpenseVoid,
  type ExpenseDetail,
  type ExpenseListResult,
} from './repo';

export async function getExpenses(
  db: SupabaseClient,
  query: ExpenseListQuery,
): Promise<ExpenseListResult> {
  return listExpenseRows(db, query);
}

export async function getExpense(
  db: SupabaseClient,
  id: string,
): Promise<ExpenseDetail> {
  const expense = await getExpenseRowById(db, id);

  if (!expense) {
    throw AppError.notFound('Expense');
  }

  const history = await getExpenseAuditRows(db, id);

  return {
    ...toExpenseListItem(expense),
    workEntry: expense.workEntry,
    history,
  };
}

export async function voidExpense(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
  reason: string,
) {
  const existing = await getExpenseRowById(db, id);

  if (!existing) {
    throw AppError.notFound('Expense');
  }

  if (
    existing.status !== 'VERIFIED' &&
    existing.status !== 'PENDING_VERIFICATION'
  ) {
    throw AppError.conflict(
      'This expense cannot be voided.',
      'INVALID_STATE',
    );
  }

  const updated = await updateExpenseVoid(db, id, reason);

  if (!updated) {
    const current = await getExpenseRowById(db, id);

    if (!current) {
      throw AppError.notFound('Expense');
    }

    throw AppError.conflict(
      'This expense cannot be voided.',
      'INVALID_STATE',
    );
  }

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'EXPENSE_VOIDED',
    entityType: 'EXPENSE',
    entityId: id,
    summary: `Admin voided expense ${updated.expenseNo} (${updated.employee.name}, ${updated.site.name})`,
    oldValue: {
      status: existing.status,
      amountPaise: existing.amountPaise,
    },
    newValue: {
      status: updated.status,
      amountPaise: updated.amountPaise,
    },
    reason,
  });

  return toExpenseListItem(updated);
}

/**
 * Voids many expenses with one reason. Each goes through voidExpense, so the
 * state check and the audit entry (one per expense) are the same as for a
 * single void. One failure does not stop the rest.
 */
export async function bulkVoidExpenses(
  db: SupabaseClient,
  auth: AuthContext,
  ids: string[],
  reason: string,
): Promise<BulkResult> {
  return runBulk(ids, (id) => voidExpense(db, auth, id, reason));
}
