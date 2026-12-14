import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthContext } from '../../types/env';
import { AppError } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import {
  getEmployee,
  getExpenseByWork,
  insertExpense,
  nextDocNo,
  updateWorkerExpense,
} from '../worker/repo';
import { toHHMM, validateMergedWork } from '../worker/service';
import {
  getEditableWorkRow,
  getWorkEntryDetail,
  updatePendingWorkRow,
} from './repo';
import { adminEditWorkSchema } from './schemas';

type DB = Record<string, unknown>;

function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/**
 * An admin fixes a pending work entry before approving it.
 *
 * - Only PENDING_VERIFICATION entries can be edited; the status stays pending.
 * - Same checks as Add Work (site active, date not in the future, no
 *   duplicate, assistant must be an active worker or sub admin with the switch on).
 * - Nothing here touches site income, visits or expense totals. Those change
 *   only when the entry is approved, using the final edited values.
 * - Old and new values are written to the audit log.
 */
export async function editPendingWorkEntry(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
  rawInput: unknown,
) {
  const patch = adminEditWorkSchema.parse(rawInput);

  const current = await getEditableWorkRow(db, id);

  if (!current || current.status === 'DRAFT') {
    throw AppError.notFound('Work entry');
  }

  if (current.status !== 'PENDING_VERIFICATION') {
    throw AppError.conflict(
      'Only pending work entries can be edited.',
      'INVALID_STATE',
    );
  }

  const merged = {
    surveyorId: patch.surveyorId ?? str(current.surveyor_id) ?? '',
    siteId: patch.siteId ?? str(current.site_id) ?? '',
    workDate: patch.workDate ?? str(current.work_date) ?? '',
    workTime: patch.workTime ?? toHHMM(str(current.work_time)),
    assistantId:
      patch.assistantId !== undefined
        ? patch.assistantId
        : str(current.assistant_id),
    remarks:
      patch.remarks !== undefined ? patch.remarks : str(current.remarks),
  };

  if (patch.surveyorId && patch.surveyorId !== str(current.surveyor_id)) {
    const surveyor = await getEmployee(db, patch.surveyorId);

    if (!surveyor || surveyor.status !== 'ACTIVE') {
      throw AppError.validation({
        surveyorId: ['Select a valid active employee.'],
      });
    }
  }

  // Same rules as Add Work, including the assistant rules.
  await validateMergedWork(db, merged.surveyorId, merged, id);

  const mapping: Record<string, string> = {
    surveyorId: 'surveyor_id',
    siteId: 'site_id',
    workDate: 'work_date',
    workTime: 'work_time',
    assistantId: 'assistant_id',
    remarks: 'remarks',
  };

  const oldValue: DB = {};
  const newValue: DB = {};

  for (const key of Object.keys(mapping)) {
    if (patch[key as keyof typeof patch] === undefined) continue;
    oldValue[key] = current[mapping[key] as string] ?? null;
    newValue[key] = patch[key as keyof typeof patch] ?? null;
  }

  const expense = await getExpenseByWork(db, id);
  const expenseId = expense ? str(expense.id) : null;

  if (patch.expense !== undefined) {
    oldValue.expense = expense && expense.status !== 'CANCELLED'
      ? { amountPaise: expense.amount_paise, categories: expense.categories }
      : null;
    newValue.expense = patch.expense;
  }

  // Expense first, then the work row, so a failing expense write cannot
  // leave a half-saved entry behind (same order as the worker edit).
  if (patch.expense === null) {
    if (expenseId) {
      await updateWorkerExpense(db, expenseId, {
        status: 'CANCELLED',
        void_reason: 'Removed by admin',
      });
    }
  } else if (patch.expense !== undefined) {
    const expenseData = {
      employee_id: merged.surveyorId,
      site_id: merged.siteId,
      expense_date: merged.workDate,
      amount_paise: patch.expense.amountPaise,
      category: patch.expense.categories[0],
      categories: patch.expense.categories,
      remarks: patch.expense.remarks ?? null,
      status: 'PENDING_VERIFICATION',
      // A removed (CANCELLED) expense is brought back by an explicit edit.
      void_reason: null,
    };

    if (expenseId) {
      await updateWorkerExpense(db, expenseId, expenseData);
    } else {
      const expenseNo = await nextDocNo(
        db,
        'EX',
        Number(merged.workDate.slice(0, 4)),
      );

      await insertExpense(db, {
        expense_no: expenseNo,
        work_entry_id: id,
        ...expenseData,
      });
    }
  } else if (
    expenseId &&
    expense?.status !== 'CANCELLED' &&
    (
      patch.siteId !== undefined ||
      patch.workDate !== undefined ||
      patch.surveyorId !== undefined
    )
  ) {
    // Expense not edited, but it must follow the work entry.
    await updateWorkerExpense(db, expenseId, {
      employee_id: merged.surveyorId,
      site_id: merged.siteId,
      expense_date: merged.workDate,
    });
  }

  await updatePendingWorkRow(db, id, {
    surveyor_id: merged.surveyorId,
    site_id: merged.siteId,
    work_date: merged.workDate,
    work_time: merged.workTime,
    assistant_id: merged.assistantId ?? null,
    remarks: merged.remarks ?? null,
    edited_by: auth.employeeId,
    edited_at: new Date().toISOString(),
  });

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'WORK_EDITED_BY_ADMIN',
    entityType: 'WORK_ENTRY',
    entityId: id,
    summary: `${auth.name} edited work entry ${String(current.entry_no)}`,
    oldValue,
    newValue,
  });

  return getWorkEntryDetail(db, id);
}
