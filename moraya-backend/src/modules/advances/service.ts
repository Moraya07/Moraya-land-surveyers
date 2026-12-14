import type { SupabaseClient } from '@supabase/supabase-js';

import type { AuthContext } from '../../types/env';
import { runBulk, type BulkResult } from '../../lib/bulk';
import { AppError } from '../../lib/errors';
import { formatAuditSummary, writeAudit } from '../../lib/audit';
import { todayIST } from '../../lib/dates';
import { getEmployeeForSalary } from '../salary/repo';
import {
  getAdvanceRow,
  getMonthlyRows,
  insertAdvanceRow,
  listAdvanceRows,
  updateAdvanceRow,
  type AdvanceDto,
} from './repo';
import type { AdvanceListQuery, CreateAdvanceBody, UpdateAdvanceBody } from './schemas';

function assertNotFuture(date: string): void {
  if (date > todayIST()) {
    throw AppError.validation({ date: ['Advance date cannot be in the future.'] });
  }
}

const auditValue = (advance: AdvanceDto) => ({
  employeeId: advance.employee.id,
  date: advance.date,
  amountPaise: advance.amountPaise,
  note: advance.note,
});

export async function getAdvances(db: SupabaseClient, query: AdvanceListQuery) {
  return listAdvanceRows(db, query);
}

export async function getAdvance(db: SupabaseClient, id: string): Promise<AdvanceDto> {
  const advance = await getAdvanceRow(db, id);
  if (!advance) throw AppError.notFound('Advance');
  return advance;
}

export async function createAdvance(
  db: SupabaseClient,
  auth: AuthContext,
  input: CreateAdvanceBody,
): Promise<AdvanceDto> {
  assertNotFuture(input.date);

  const employee = await getEmployeeForSalary(db, input.employeeId);
  if (!employee) throw AppError.notFound('Employee');

  const advance = await insertAdvanceRow(db, {
    employeeId: input.employeeId,
    date: input.date,
    amountPaise: input.amountPaise,
    note: input.note || null,
    createdBy: auth.employeeId,
  });

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'ADVANCE_CREATED',
    entityType: 'ADVANCE',
    entityId: advance.id,
    summary: formatAuditSummary({
      actorName: auth.name,
      verb: 'gave an advance to',
      target: `${advance.employee.name} (${advance.date})`,
    }),
    newValue: auditValue(advance),
  });

  return advance;
}

export async function updateAdvance(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
  input: UpdateAdvanceBody,
): Promise<AdvanceDto> {
  const existing = await getAdvance(db, id);

  const patch: Record<string, string | number | null> = {};
  if (input.amountPaise !== undefined) patch.amount_paise = input.amountPaise;
  if (input.date !== undefined) {
    assertNotFuture(input.date);
    patch.advance_date = input.date;
  }
  if (input.note !== undefined) patch.note = input.note || null;

  const updated = await updateAdvanceRow(db, id, patch);
  if (!updated) throw AppError.notFound('Advance');

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'ADVANCE_UPDATED',
    entityType: 'ADVANCE',
    entityId: id,
    summary: formatAuditSummary({
      actorName: auth.name,
      verb: 'updated the advance of',
      target: `${updated.employee.name} (${updated.date})`,
    }),
    oldValue: auditValue(existing),
    newValue: auditValue(updated),
  });

  return updated;
}

/** Soft delete: the row stays in the database for the record. */
export async function deleteAdvance(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
): Promise<{ id: string }> {
  const existing = await getAdvance(db, id);

  const deleted = await updateAdvanceRow(db, id, {
    deleted_at: new Date().toISOString(),
    deleted_by: auth.employeeId,
  });
  if (!deleted) throw AppError.notFound('Advance');

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'ADVANCE_DELETED',
    entityType: 'ADVANCE',
    entityId: id,
    summary: formatAuditSummary({
      actorName: auth.name,
      verb: 'deleted the advance of',
      target: `${existing.employee.name} (${existing.date})`,
    }),
    oldValue: auditValue(existing),
  });

  return { id };
}

/**
 * Deletes many advances, one at a time, through the same code as the single
 * delete (soft delete and one audit entry per advance). One failure does not
 * stop the rest.
 */
export async function bulkDeleteAdvances(
  db: SupabaseClient,
  auth: AuthContext,
  ids: string[],
): Promise<BulkResult> {
  return runBulk(ids, (id) => deleteAdvance(db, auth, id));
}

export interface MonthlyTotalRow {
  employee: AdvanceDto['employee'];
  month: string;
  salaryTotalPaise: number;
  advanceTotalPaise: number;
  /** Calculated, never stored. Negative when the advance is more than the salary. */
  payingBalancePaise: number;
}

export interface MonthlyGrandTotals {
  salaryTotalPaise: number;
  advanceTotalPaise: number;
  payingBalancePaise: number;
}

/** Paying balance = salary total - advance total. It can be negative. */
export function payingBalance(salaryTotalPaise: number, advanceTotalPaise: number): number {
  return salaryTotalPaise - advanceTotalPaise;
}

/**
 * Per employee per month. Salary and advance are stored and added up
 * separately; the paying balance is only worked out here, for the answer.
 */
export async function getMonthlyTotals(db: SupabaseClient, query: AdvanceListQuery) {
  const { salary, advances, approximate } = await getMonthlyRows(db, query);
  const groups = new Map<string, MonthlyTotalRow>();

  const group = (employee: AdvanceDto['employee'], month: string) => {
    const key = `${month}|${employee.id}`;
    let row = groups.get(key);
    if (!row) {
      row = { employee, month, salaryTotalPaise: 0, advanceTotalPaise: 0, payingBalancePaise: 0 };
      groups.set(key, row);
    }
    return row;
  };

  for (const entry of salary) {
    const employee = {
      id: entry.employee.id,
      name: entry.employee.name,
      employeeCode: entry.employee.employee_code,
      designation: entry.employee.designation,
    };
    group(employee, entry.period_month).salaryTotalPaise += Number(entry.amount_paise);
  }

  for (const advance of advances) {
    group(advance.employee, advance.date.slice(0, 7)).advanceTotalPaise += advance.amountPaise;
  }

  const rows = [...groups.values()].sort(
    (a, b) => b.month.localeCompare(a.month) || a.employee.name.localeCompare(b.employee.name),
  );
  const from = (query.page - 1) * query.pageSize;

  // Totals cover every matching row, not just the page that is returned.
  const totals: MonthlyGrandTotals = { salaryTotalPaise: 0, advanceTotalPaise: 0, payingBalancePaise: 0 };
  for (const row of rows) {
    row.payingBalancePaise = payingBalance(row.salaryTotalPaise, row.advanceTotalPaise);
    totals.salaryTotalPaise += row.salaryTotalPaise;
    totals.advanceTotalPaise += row.advanceTotalPaise;
  }
  totals.payingBalancePaise = payingBalance(totals.salaryTotalPaise, totals.advanceTotalPaise);

  return {
    rows: rows.slice(from, from + query.pageSize),
    total: rows.length,
    totals,
    totalsApproximate: approximate,
  };
}
