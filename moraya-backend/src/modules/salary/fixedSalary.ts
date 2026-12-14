// U6: fixed monthly salary, repeated automatically each month.
//
// Records are created lazily (no cron): every salary read calls
// ensureSalaryRecords(), which fills in each missing month from the month the
// fixed salary started up to the current IST month. Running it many times is
// safe: a month that already has ANY record (auto, manual or cancelled) is
// skipped, and the unique index salary_records_auto_month_uq stops two
// parallel requests from creating the same automatic record twice.

import type { SupabaseClient } from '@supabase/supabase-js';

import type { AuthContext } from '../../types/env';
import { runBulk, type BulkResult } from '../../lib/bulk';
import { AppError, fromSupabaseError } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import { todayIST } from '../../lib/dates';
import { applyDefaultEmployeeOrder } from '../../lib/employeeOrder';

/** Marks an automatic record that was cancelled only because the fixed salary was removed. */
export const FIXED_SALARY_REMOVED = 'Fixed salary removed';

const PAGE = 1000;

export interface FixedSalaryEmployee {
  id: string;
  name: string;
  date_of_joining: string;
  monthly_salary_paise: number;
  salary_from_month: string | null;
}

export interface PlannedSalary {
  employeeId: string;
  employeeName: string;
  periodMonth: string;
  amountPaise: number;
}

export function currentMonthIST(now: Date = new Date()): string {
  return todayIST(now).slice(0, 7);
}

export function shiftMonth(month: string, by: number): string {
  const total = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + by;
  const year = Math.floor(total / 12);
  return `${year}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** First month an employee can get an automatic record. */
function firstMonth(employee: FixedSalaryEmployee): string | null {
  if (!employee.salary_from_month) return null;
  const joined = employee.date_of_joining.slice(0, 7);
  return joined > employee.salary_from_month ? joined : employee.salary_from_month;
}

/** Pure: which records are missing. `existing` holds "employeeId|YYYY-MM" keys. */
export function planSalaryRecords(
  employees: FixedSalaryEmployee[],
  existing: Set<string>,
  upToMonth: string,
): PlannedSalary[] {
  const planned: PlannedSalary[] = [];

  for (const employee of employees) {
    const amountPaise = Number(employee.monthly_salary_paise);
    let month = firstMonth(employee);
    if (amountPaise <= 0 || !month) continue;

    for (; month <= upToMonth; month = shiftMonth(month, 1)) {
      if (existing.has(`${employee.id}|${month}`)) continue;
      planned.push({
        employeeId: employee.id,
        employeeName: employee.name,
        periodMonth: month,
        amountPaise,
      });
    }
  }

  return planned;
}

async function existingKeys(
  db: SupabaseClient,
  employeeIds: string[],
  fromMonth: string,
): Promise<Set<string>> {
  const keys = new Set<string>();

  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from('salary_records')
      .select('employee_id,period_month')
      .in('employee_id', employeeIds)
      .gte('period_month', fromMonth)
      .order('id')
      .range(from, from + PAGE - 1);
    if (error) throw fromSupabaseError(error);

    const rows = (data ?? []) as { employee_id: string; period_month: string }[];
    for (const row of rows) keys.add(`${row.employee_id}|${row.period_month}`);
    if (rows.length < PAGE) return keys;
  }
}

const insertRow = (item: PlannedSalary) => ({
  employee_id: item.employeeId,
  period_month: item.periodMonth,
  amount_paise: item.amountPaise,
  paid_amount_paise: 0,
  status: 'PENDING',
  is_auto: true,
});

/** Inserts the planned rows. A row another request already made is skipped. */
async function insertPlanned(db: SupabaseClient, planned: PlannedSalary[]) {
  const insert = (items: PlannedSalary[]) =>
    db.from('salary_records').insert(items.map(insertRow)).select('id,employee_id,period_month');

  type Inserted = { id: string; employee_id: string; period_month: string };

  const batch = await insert(planned);
  if (!batch.error) return (batch.data ?? []) as Inserted[];
  if (batch.error.code !== '23505') throw fromSupabaseError(batch.error);

  const made: Inserted[] = [];
  for (const item of planned) {
    const one = await insert([item]);
    if (!one.error) made.push(...((one.data ?? []) as Inserted[]));
    else if (one.error.code !== '23505') throw fromSupabaseError(one.error);
  }
  return made;
}

export async function ensureSalaryRecords(
  db: SupabaseClient,
  options: { employeeId?: string; upToMonth?: string; now?: Date } = {},
): Promise<number> {
  const current = currentMonthIST(options.now);
  const upTo = options.upToMonth && options.upToMonth < current ? options.upToMonth : current;

  let query = db
    .from('employees')
    .select('id,name,date_of_joining,monthly_salary_paise,salary_from_month')
    .eq('status', 'ACTIVE')
    .gt('monthly_salary_paise', 0);
  if (options.employeeId) query = query.eq('id', options.employeeId);

  const { data, error } = await query.range(0, PAGE - 1);
  if (error) throw fromSupabaseError(error);

  const employees = ((data ?? []) as FixedSalaryEmployee[]).filter(firstMonth);
  if (employees.length === 0) return 0;

  const earliest = employees.map((e) => firstMonth(e) as string).sort()[0] as string;
  const existing = await existingKeys(db, employees.map((e) => e.id), earliest);
  const planned = planSalaryRecords(employees, existing, upTo);
  if (planned.length === 0) return 0;

  const made = await insertPlanned(db, planned);
  if (made.length === 0) return 0;

  // One audit row per record. No actor: the system created it.
  const byKey = new Map(planned.map((p) => [`${p.employeeId}|${p.periodMonth}`, p]));
  const audit = await db.from('audit_logs').insert(
    made.map((row) => {
      const item = byKey.get(`${row.employee_id}|${row.period_month}`);
      return {
        actor_id: null,
        action: 'SALARY_CREATED',
        entity_type: 'SALARY',
        entity_id: row.id,
        summary: `Fixed salary added automatically for ${item?.employeeName ?? 'employee'} (${row.period_month})`,
        new_value: {
          employeeId: row.employee_id,
          periodMonth: row.period_month,
          amountPaise: item?.amountPaise ?? null,
          status: 'PENDING',
        },
      };
    }),
  );
  if (audit.error) throw fromSupabaseError(audit.error);

  return made.length;
}

/**
 * For home screens and the worker view: a failure here must not take the whole
 * page down. It is logged and the next request tries again.
 */
export async function ensureSalaryRecordsSafely(
  db: SupabaseClient,
  options: { employeeId?: string } = {},
): Promise<void> {
  try {
    await ensureSalaryRecords(db, options);
  } catch (error) {
    console.error('Could not create monthly salary records', error);
  }
}

export interface FixedSalaryDto {
  employee: { id: string; name: string; employeeCode: string; designation: string };
  monthlySalaryPaise: number;
}

export async function listFixedSalaries(db: SupabaseClient): Promise<FixedSalaryDto[]> {
  const { data, error } = await applyDefaultEmployeeOrder(
    db
      .from('employees')
      .select('id,name,employee_code,designation,monthly_salary_paise')
      .eq('status', 'ACTIVE'),
  ).range(0, PAGE - 1);
  if (error) throw fromSupabaseError(error);

  return ((data ?? []) as {
    id: string;
    name: string;
    employee_code: string;
    designation: string;
    monthly_salary_paise: number;
  }[]).map((row) => ({
    employee: {
      id: row.id,
      name: row.name,
      employeeCode: row.employee_code,
      designation: row.designation,
    },
    monthlySalaryPaise: Number(row.monthly_salary_paise),
  }));
}

/** What happened to the current month's record. */
export type ThisMonthResult = 'applied' | 'kept' | 'removed' | 'none';

/**
 * Sets an employee's fixed salary. Older months keep their amount. This month
 * follows the new amount only if its automatic record is still untouched
 * (pending, nothing paid, amount not edited by hand).
 */
export async function setFixedSalary(
  db: SupabaseClient,
  auth: AuthContext,
  employeeId: string,
  amountPaise: number,
  now: Date = new Date(),
): Promise<{ monthlySalaryPaise: number; thisMonth: ThisMonthResult }> {
  const { data, error } = await db
    .from('employees')
    .select('id,name,status,monthly_salary_paise,salary_from_month')
    .eq('id', employeeId)
    .maybeSingle();
  if (error) throw fromSupabaseError(error);
  if (!data) throw AppError.notFound('Employee');
  if (data.status !== 'ACTIVE') {
    throw AppError.conflict('Only active employees can have a fixed salary.', 'INVALID_STATE');
  }

  const oldPaise = Number(data.monthly_salary_paise);
  if (oldPaise === amountPaise) return { monthlySalaryPaise: oldPaise, thisMonth: 'none' };

  const month = currentMonthIST(now);

  // Months not opened yet must be created with the OLD amount first.
  if (oldPaise > 0) {
    await ensureSalaryRecords(db, { employeeId, upToMonth: shiftMonth(month, -1), now });
  }

  const update = await db
    .from('employees')
    .update({
      monthly_salary_paise: amountPaise,
      // A new (or restarted) fixed salary starts this month, never in the past.
      salary_from_month: oldPaise > 0 ? data.salary_from_month : month,
    })
    .eq('id', employeeId);
  if (update.error) throw fromSupabaseError(update.error);

  let thisMonth: ThisMonthResult = 'none';

  const records = await db
    .from('salary_records')
    .select('id,amount_paise,paid_amount_paise,status,is_auto,cancel_reason')
    .eq('employee_id', employeeId)
    .eq('period_month', month);
  if (records.error) throw fromSupabaseError(records.error);

  const rows = (records.data ?? []) as {
    id: string;
    amount_paise: number;
    paid_amount_paise: number;
    status: string;
    is_auto: boolean;
    cancel_reason: string | null;
  }[];
  const auto = rows.find((row) => row.is_auto);

  if (auto) {
    const untouched =
      auto.status === 'PENDING' &&
      Number(auto.paid_amount_paise) === 0 &&
      Number(auto.amount_paise) === oldPaise;
    const removedEarlier =
      auto.status === 'CANCELLED' && auto.cancel_reason === FIXED_SALARY_REMOVED;

    let patch: Record<string, unknown> | null = null;
    if (untouched && amountPaise > 0) patch = { amount_paise: amountPaise };
    else if (untouched) patch = { status: 'CANCELLED', cancel_reason: FIXED_SALARY_REMOVED };
    else if (removedEarlier && amountPaise > 0) {
      patch = { status: 'PENDING', cancel_reason: null, amount_paise: amountPaise };
    }

    if (patch) {
      const changed = await db.from('salary_records').update(patch).eq('id', auto.id);
      if (changed.error) throw fromSupabaseError(changed.error);
      thisMonth = amountPaise > 0 ? 'applied' : 'removed';
    } else {
      thisMonth = 'kept';
    }
  } else if (rows.length > 0) {
    thisMonth = 'kept';
  } else if (amountPaise > 0) {
    const made = await ensureSalaryRecords(db, { employeeId, now });
    thisMonth = made > 0 ? 'applied' : 'none';
  }

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'SALARY_FIXED_UPDATED',
    entityType: 'EMPLOYEE',
    entityId: employeeId,
    summary: `${auth.name} changed the fixed salary of ${data.name}`,
    oldValue: { monthlySalaryPaise: oldPaise },
    newValue: { monthlySalaryPaise: amountPaise },
  });

  return { monthlySalaryPaise: amountPaise, thisMonth };
}

/**
 * Sets the same fixed salary for many employees. Each one goes through
 * setFixedSalary, so the rules for this month and the audit entry (one per
 * employee) are the same as for a single change. One failure (for example an
 * inactive employee) does not stop the rest.
 */
export async function bulkSetFixedSalary(
  db: SupabaseClient,
  auth: AuthContext,
  employeeIds: string[],
  amountPaise: number,
  now: Date = new Date(),
): Promise<BulkResult> {
  return runBulk(employeeIds, (id) => setFixedSalary(db, auth, id, amountPaise, now));
}

/** Before an employee is deactivated: create the months they were active for. */
export async function closeSalaryMonths(db: SupabaseClient, employeeId: string): Promise<void> {
  await ensureSalaryRecords(db, { employeeId });
}

/** After reactivation the inactive months must not be filled in. */
export async function restartSalaryMonths(
  db: SupabaseClient,
  employeeId: string,
  now: Date = new Date(),
): Promise<void> {
  const { error } = await db
    .from('employees')
    .update({ salary_from_month: currentMonthIST(now) })
    .eq('id', employeeId)
    .gt('monthly_salary_paise', 0);
  if (error) throw fromSupabaseError(error);
}
