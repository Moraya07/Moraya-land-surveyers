
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthContext } from '../../types/env';
import { AppError, fromSupabaseError } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import { todayIST, isFutureIST } from '../../lib/dates';
import { isAdmin } from '../../middleware/rbac';
import { cancelVisitIncome } from './visitIncome';
import {
  listWorkerWork,
  getWorkerWorkRow,
  getWorkerWorkDetail,
  getActiveSite,
  getEmployee,
  findDuplicateWork,
  nextDocNo,
  insertWork,
  insertExpense,
  deleteWork,
  updateWork,
  getExpenseByWork,
  updateWorkerExpense,
  removeWorkerExpense,
  listWorkerExpenses,
  getWorkerExpense,
  listWorkerSites,
  getWorkerSite,
  listWorkerSalary,
  getWorkerSalary,
  type WorkerWorkDetail,
} from './repo';
import {
  workerWorkListSchema,
  workerWorkCreateSchema,
  workerWorkUpdateSchema,
  workerCancelSchema,
  workerExpenseListSchema,
  workerSiteListSchema,
  workerSalaryListSchema,
} from './schemas';
import type {
  WorkerWorkCreate,
  WorkerWorkUpdate,
} from './schemas';

type DB = Record<string, unknown>;

function record(value: unknown): DB {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as DB
    : {};
}

function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/**
 * Postgres returns `time` columns as HH:MM:SS. The API, the form and the
 * future-time check all use HH:MM, so cut the seconds off.
 */
export function toHHMM(value: string | null | undefined): string {
  return (value ?? '').slice(0, 5);
}

export function assertWorkDateNotFuture(
  date: string,
  time: string,
  now?: Date,
): void {
  if (isFutureIST(date, time, now)) {
    throw AppError.validation({
      workDate: ['Work date and time cannot be in the future.'],
    });
  }
}

function assertSiteActive(site: DB | null): asserts site is DB {
  if (!site || site.status !== 'ACTIVE') {
    throw AppError.conflict(
      'This site is not accepting new work.',
      'CONFLICT',
    );
  }
}

function assertAssistantValid(
  employee: DB | null,
  callerId: string,
): void {
  if (!employee || employee.status !== 'ACTIVE' || employee.id === callerId) {
    throw AppError.validation({
      assistantId: ['Select a valid active assistant other than yourself.'],
    });
  }

  // The main admin can never assist, even if an old entry already has one
  // (it must be changed before it is saved).
  if (employee.role === 'MAIN_ADMIN') {
    throw AppError.validation({
      assistantId: ['The main admin cannot be an assistant.'],
    });
  }

  // Workers and sub admins can assist unless the switch is turned off on
  // their profile. A missing value counts as on (older rows).
  if (employee.can_be_assistant === false) {
    throw AppError.validation({
      assistantId: ['This employee cannot be selected as an assistant.'],
    });
  }
}

export async function validateMergedWork(
  db: SupabaseClient,
  employeeId: string,
  input: {
    siteId: string;
    workDate: string;
    workTime: string;
    assistantId?: string | null;
  },
  excludeId?: string,
): Promise<void> {
  assertWorkDateNotFuture(input.workDate, input.workTime);

  const site = await getActiveSite(db, input.siteId);
  assertSiteActive(site);

  if (input.assistantId) {
    const assistant = await getEmployee(db, input.assistantId);
    assertAssistantValid(assistant, employeeId);
  }

  const duplicate = await findDuplicateWork(
    db,
    employeeId,
    input.siteId,
    input.workDate,
    input.workTime,
    excludeId,
  );

  if (duplicate) {
    throw AppError.conflict(
      'You already submitted work for this site at this time.',
      'DUPLICATE',
    );
  }
}

function workSnapshot(input: DB): DB {
  return {
    siteId: input.siteId,
    workDate: input.workDate,
    workTime: input.workTime,
    assistantId: input.assistantId ?? null,
    remarks: input.remarks ?? null,
    expense: input.expense ?? null,
  };
}

async function getDetailOwned(
  db: SupabaseClient,
  id: string,
  employeeId: string,
): Promise<WorkerWorkDetail> {
  const row = await getWorkerWorkRow(db, id, employeeId);

  if (!row) {
    throw AppError.notFound('Work entry');
  }

  return getWorkerWorkDetail(db, row);
}

export async function listWork(
  db: SupabaseClient,
  auth: AuthContext,
  query: unknown,
) {
  const filters = workerWorkListSchema.parse(query);
  return listWorkerWork(db, auth.employeeId, filters);
}

export async function getWork(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
) {
  const row = await getWorkerWorkRow(db, id, auth.employeeId);

  if (!row) {
    throw AppError.notFound('Work entry');
  }

  const detail = await getWorkerWorkDetail(db, row);

  if (detail.assistant?.id === auth.employeeId) {
    return { ...detail, expense: null };
  }

  return detail;
}

/**
 * Who the work is recorded for. A worker always records for themselves.
 * An admin (main or sub) may pick themselves or any active employee; the
 * entry then belongs to that employee and `created_by` keeps the admin.
 */
async function resolveSurveyorId(
  db: SupabaseClient,
  auth: AuthContext,
  requested: string | undefined,
): Promise<string> {
  if (!requested || requested === auth.employeeId) {
    return auth.employeeId;
  }

  if (!isAdmin(auth)) {
    throw AppError.forbidden('You can only add work for yourself.');
  }

  const employee = await getEmployee(db, requested);

  if (!employee || employee.status !== 'ACTIVE') {
    throw AppError.validation({
      surveyorId: ['Select a valid active employee.'],
    });
  }

  return requested;
}

export async function createWork(
  db: SupabaseClient,
  auth: AuthContext,
  rawInput: unknown,
) {
  const input = workerWorkCreateSchema.parse(rawInput) as WorkerWorkCreate;

  const surveyorId = await resolveSurveyorId(db, auth, input.surveyorId);
  const onBehalf = surveyorId !== auth.employeeId;

  await validateMergedWork(db, surveyorId, input);

  // FIX: todayIST() returns a date string, not an object.
  const istDate = todayIST();

  const year = Number(istDate.slice(0, 4));
  const entryNo = await nextDocNo(db, 'WE', year);

  const created = await insertWork(db, {
    entry_no: entryNo,
    surveyor_id: surveyorId,
    created_by: auth.employeeId,
    site_id: input.siteId,
    work_date: input.workDate,
    work_time: input.workTime,
    assistant_id: input.assistantId ?? null,
    remarks: input.remarks ?? null,
    status: 'DRAFT',
    version: 1,
  });

  const workId = str(created.id);

  if (!workId) {
    throw AppError.internal();
  }

  try {
    if (input.expense) {
      const expenseNo = await nextDocNo(db, 'EX', year);

      await insertExpense(db, {
        expense_no: expenseNo,
        work_entry_id: workId,
        employee_id: surveyorId,
        site_id: input.siteId,
        expense_date: input.workDate,
        amount_paise: input.expense.amountPaise,
        category: input.expense.categories[0],
        categories: input.expense.categories,
        remarks: input.expense.remarks ?? null,
        status: 'DRAFT',
      });
    }

    if (!input.asDraft) {
      // Submitting does not touch the site's income, visits or expense. They
      // change only when an admin approves the entry.
      const { error } = await db.rpc('transition_work_entry', {
        p_work_entry_id: workId,
        p_actor_id: auth.employeeId,
        p_action: 'SUBMIT',
        p_reason: null,
      });

      if (error) {
        throw fromSupabaseError(error);
      }
    }
  } catch (error) {
    await deleteWork(db, workId);
    throw error;
  }

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'WORK_CREATED',
    entityType: 'WORK_ENTRY',
    entityId: workId,
    summary: onBehalf
      ? `Admin created work entry ${entryNo} for another employee`
      : `${isAdmin(auth) ? 'Admin' : 'Worker'} created work entry ${entryNo}`,
    newValue: {
      ...workSnapshot(input as unknown as DB),
      surveyorId,
    },
  });

  if (!input.asDraft) {
    await writeAudit(db, {
      actorId: auth.employeeId,
      action: 'WORK_SUBMITTED',
      entityType: 'WORK_ENTRY',
      entityId: workId,
      summary: `${isAdmin(auth) ? 'Admin' : 'Worker'} submitted work entry ${entryNo}`,
      newValue: { status: 'PENDING_VERIFICATION' },
    });
  }

  return getDetailOwned(db, workId, surveyorId);
}

export async function updateWorkEntry(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
  rawInput: unknown,
) {
  const patch = workerWorkUpdateSchema.parse(rawInput) as WorkerWorkUpdate;

  const current = await getWorkerWorkRow(db, id, auth.employeeId);

  if (!current || current.surveyor_id !== auth.employeeId) {
    throw AppError.notFound('Work entry');
  }

  if (!['DRAFT', 'CHANGES_REQUESTED'].includes(String(current.status))) {
    throw AppError.conflict(
      'This entry can no longer be edited.',
      'LOCKED',
    );
  }

  const merged = {
    siteId: patch.siteId ?? str(current.site_id) ?? '',
    workDate: patch.workDate ?? str(current.work_date) ?? '',
    workTime: patch.workTime ?? toHHMM(str(current.work_time)),
    assistantId:
      patch.assistantId !== undefined
        ? patch.assistantId
        : str(current.assistant_id),
    remarks:
      patch.remarks !== undefined
        ? patch.remarks
        : str(current.remarks),
  };

  await validateMergedWork(db, auth.employeeId, merged, id);

  const oldValue: DB = {};
  const newValue: DB = {};

  const mapping: Record<string, string> = {
    siteId: 'site_id',
    workDate: 'work_date',
    workTime: 'work_time',
    assistantId: 'assistant_id',
    remarks: 'remarks',
  };

  for (const key of Object.keys(patch)) {
    oldValue[key] = current[mapping[key] ?? key] ?? null;
    newValue[key] = patch[key as keyof WorkerWorkUpdate] ?? null;
  }

  // Write the expense first, then the work row, so a failing expense write
  // cannot leave a half-saved entry behind.
  const expense = await getExpenseByWork(db, id);
  const expenseId = expense ? str(expense.id) : null;

  if (patch.expense === null) {
    if (expenseId) {
      await removeWorkerExpense(db, expenseId);
    }
  } else if (patch.expense !== undefined) {
    const expenseData = {
      employee_id: auth.employeeId,
      site_id: merged.siteId,
      expense_date: merged.workDate,
      amount_paise: patch.expense.amountPaise,
      category: patch.expense.categories[0],
      categories: patch.expense.categories,
      remarks: patch.expense.remarks ?? null,
      status: current.status,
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
    (patch.siteId !== undefined || patch.workDate !== undefined)
  ) {
    // Expense not edited, but its site/date must follow the work entry.
    await updateWorkerExpense(db, expenseId, {
      site_id: merged.siteId,
      expense_date: merged.workDate,
    });
  }

  await updateWork(db, id, {
    site_id: merged.siteId,
    work_date: merged.workDate,
    work_time: merged.workTime,
    assistant_id: merged.assistantId ?? null,
    remarks: merged.remarks ?? null,
  });

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'WORK_UPDATED',
    entityType: 'WORK_ENTRY',
    entityId: id,
    summary: `Worker updated work entry ${String(current.entry_no)}`,
    oldValue,
    newValue,
  });

  return getDetailOwned(db, id, auth.employeeId);
}

export async function submitWork(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
) {
  const row = await getWorkerWorkRow(db, id, auth.employeeId);

  if (!row || row.surveyor_id !== auth.employeeId) {
    throw AppError.notFound('Work entry');
  }

  if (!['DRAFT', 'CHANGES_REQUESTED'].includes(String(row.status))) {
    throw AppError.conflict(
      'This entry cannot be submitted.',
      'LOCKED',
    );
  }

  await validateMergedWork(
    db,
    auth.employeeId,
    {
      siteId: str(row.site_id) ?? '',
      workDate: str(row.work_date) ?? '',
      workTime: toHHMM(str(row.work_time)),
      assistantId: str(row.assistant_id),
    },
    id,
  );

  // Resubmitting does not touch the site's income, visits or expense. They
  // change only when an admin approves the entry.
  const { error } = await db.rpc('transition_work_entry', {
    p_work_entry_id: id,
    p_actor_id: auth.employeeId,
    p_action: 'SUBMIT',
    p_reason: null,
  });

  if (error) {
    throw fromSupabaseError(error);
  }

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'WORK_SUBMITTED',
    entityType: 'WORK_ENTRY',
    entityId: id,
    summary: `Worker submitted work entry ${String(row.entry_no)}`,
    oldValue: { status: row.status },
    newValue: { status: 'PENDING_VERIFICATION' },
  });

  return getDetailOwned(db, id, auth.employeeId);
}

export async function cancelWork(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
  rawInput: unknown,
) {
  const input = workerCancelSchema.parse(rawInput);

  const row = await getWorkerWorkRow(db, id, auth.employeeId);

  if (!row || row.surveyor_id !== auth.employeeId) {
    throw AppError.notFound('Work entry');
  }

  if (!['DRAFT', 'PENDING_VERIFICATION'].includes(String(row.status))) {
    throw AppError.conflict(
      'This entry cannot be cancelled.',
      'LOCKED',
    );
  }

  const reason = input.reason ?? 'Cancelled by worker';

  const { error } = await db.rpc('transition_work_entry', {
    p_work_entry_id: id,
    p_actor_id: auth.employeeId,
    p_action: 'CANCEL',
    p_reason: reason,
  });

  if (error) {
    throw fromSupabaseError(error);
  }

  await cancelVisitIncome(db, id, 'Work entry cancelled');

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'WORK_CANCELLED',
    entityType: 'WORK_ENTRY',
    entityId: id,
    summary: `Worker cancelled work entry ${String(row.entry_no)}`,
    oldValue: { status: row.status },
    newValue: { status: 'CANCELLED' },
    reason,
  });

  return getDetailOwned(db, id, auth.employeeId);
}

export async function listExpenses(
  db: SupabaseClient,
  auth: AuthContext,
  query: unknown,
) {
  return listWorkerExpenses(
    db,
    auth.employeeId,
    workerExpenseListSchema.parse(query),
  );
}

export async function getExpense(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
) {
  const item = await getWorkerExpense(db, id, auth.employeeId);

  if (!item) {
    throw AppError.notFound('Expense');
  }

  return item;
}

export async function listSites(
  db: SupabaseClient,
  auth: AuthContext,
  query: unknown,
) {
  return listWorkerSites(
    db,
    auth.employeeId,
    workerSiteListSchema.parse(query),
  );
}

export async function getSite(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
) {
  const site = await getWorkerSite(db, id, auth.employeeId);

  if (!site) {
    throw AppError.notFound('Site');
  }

  return site;
}

function mapSalaryRow(value: unknown) {
  const r = record(value);
  const employee = record(r.employee);

  const amount =
    typeof r.amount_paise === 'number' ? r.amount_paise : 0;

  const paid =
    typeof r.paid_amount_paise === 'number'
      ? r.paid_amount_paise
      : 0;

  return {
    id: str(r.id) ?? '',
    employee: {
      id: str(employee.id) ?? '',
      name: str(employee.name) ?? '',
      employeeCode: str(employee.employee_code) ?? '',
      designation: str(employee.designation) ?? '',
    },
    periodMonth: str(r.period_month) ?? '',
    amountPaise: amount,
    paidAmountPaise: paid,
    pendingPaise: Math.max(0, amount - paid),
    creditedDate: str(r.credited_date),
    status: str(r.status) ?? '',
    remarks: str(r.remarks),
    cancelReason: str(r.cancel_reason),
    createdAt: str(r.created_at) ?? '',
  };
}

export async function listSalary(
  db: SupabaseClient,
  auth: AuthContext,
  query: unknown,
) {
  if (!auth.salaryVisible) {
    throw AppError.forbidden(
      'Salary details are not available for your account.',
      'SALARY_HIDDEN',
    );
  }

  const result = await listWorkerSalary(
    db,
    auth.employeeId,
    workerSalaryListSchema.parse(query),
  );

  return {
    rows: result.rows.map(mapSalaryRow),
    total: result.total,
  };
}

export async function getSalary(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
) {
  if (!auth.salaryVisible) {
    throw AppError.forbidden(
      'Salary details are not available for your account.',
      'SALARY_HIDDEN',
    );
  }

  const row = await getWorkerSalary(db, id, auth.employeeId);

  if (!row) {
    throw AppError.notFound('Salary');
  }

  return mapSalaryRow(row);
}
