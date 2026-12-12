import type { SupabaseClient } from '@supabase/supabase-js';

import { AppError, fromSupabaseError } from '../../lib/errors';
import { monthRange } from '../../lib/dates';
import type { AdvanceListQuery } from './schemas';

export interface AdvanceDto {
  id: string;
  employee: {
    id: string;
    name: string;
    employeeCode: string;
    designation: string;
  };
  date: string;
  amountPaise: number;
  note: string | null;
  createdAt: string;
}

interface DbEmployee {
  id: string;
  name: string;
  employee_code: string;
  designation: string;
}

interface DbAdvanceRow {
  id: string;
  employee_id: string;
  advance_date: string;
  amount_paise: number;
  note: string | null;
  created_at: string;
  employee: DbEmployee | null;
}

/** Rows read at most for totals and the monthly summary. */
export const SUMMARY_ROW_CAP = 5000;

const TABLE = 'salary_advances';
const SELECT =
  'id,employee_id,advance_date,amount_paise,note,created_at,employee:employees!employee_id!inner(id,name,employee_code,designation)';

function mapRow(row: DbAdvanceRow): AdvanceDto {
  if (!row.employee) throw AppError.internal();

  return {
    id: row.id,
    employee: {
      id: row.employee.id,
      name: row.employee.name,
      employeeCode: row.employee.employee_code,
      designation: row.employee.designation,
    },
    date: row.advance_date,
    amountPaise: Number(row.amount_paise),
    note: row.note,
    createdAt: row.created_at,
  };
}

function escapeLike(value: string): string {
  return value.replace(/[%_]/g, '\\$&');
}

// Typed loosely on purpose: the Supabase builder generics are too deep for TypeScript here.
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
function applyFilters(builder: any, query: Omit<AdvanceListQuery, 'page' | 'pageSize'>): any {
  let next = builder;
  if (query.employeeId) next = next.eq('employee_id', query.employeeId);
  if (query.fromMonth) next = next.gte('advance_date', monthRange(query.fromMonth).from);
  if (query.toMonth) next = next.lte('advance_date', monthRange(query.toMonth).to);
  if (query.q) next = next.ilike('employee.name', `%${escapeLike(query.q)}%`);
  return next;
}

/** Supabase returns at most 1000 rows per request, so read in pages. */
async function readAll<T>(
  run: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>,
): Promise<{ rows: T[]; approximate: boolean }> {
  const rows: T[] = [];

  for (let from = 0; from < SUMMARY_ROW_CAP; from += 1000) {
    const { data, error } = await run(from, from + 999);
    if (error) throw fromSupabaseError(error);
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < 1000) return { rows, approximate: false };
  }

  return { rows, approximate: true };
}

export async function listAdvanceRows(db: SupabaseClient, query: AdvanceListQuery) {
  const from = (query.page - 1) * query.pageSize;

  const [listResult, totals] = await Promise.all([
    applyFilters(
      db.from(TABLE).select(SELECT, { count: 'exact' }).is('deleted_at', null),
      query,
    )
      .order('advance_date', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, from + query.pageSize - 1),
    readAll<{ amount_paise: number }>((start, end) =>
      applyFilters(
        db.from(TABLE)
          .select('amount_paise,employee:employees!employee_id!inner(name)')
          .is('deleted_at', null),
        query,
      ).order('id').range(start, end)),
  ]);

  if (listResult.error) throw fromSupabaseError(listResult.error);

  const amountPaise = totals.rows.reduce((total, row) => total + Number(row.amount_paise), 0);

  return {
    rows: ((listResult.data ?? []) as unknown as DbAdvanceRow[]).map(mapRow),
    total: listResult.count ?? 0,
    totals: { amountPaise },
    totalsApproximate: totals.approximate,
  };
}

export async function getAdvanceRow(db: SupabaseClient, id: string): Promise<AdvanceDto | null> {
  const { data, error } = await db
    .from(TABLE).select(SELECT).eq('id', id).is('deleted_at', null).maybeSingle();
  if (error) throw fromSupabaseError(error);
  return data ? mapRow(data as unknown as DbAdvanceRow) : null;
}

export async function insertAdvanceRow(
  db: SupabaseClient,
  input: { employeeId: string; date: string; amountPaise: number; note: string | null; createdBy: string },
): Promise<AdvanceDto> {
  const { data, error } = await db
    .from(TABLE)
    .insert({
      employee_id: input.employeeId,
      advance_date: input.date,
      amount_paise: input.amountPaise,
      note: input.note,
      created_by: input.createdBy,
    })
    .select(SELECT)
    .single();
  if (error) throw fromSupabaseError(error);
  if (!data) throw AppError.internal();
  return mapRow(data as unknown as DbAdvanceRow);
}

export async function updateAdvanceRow(
  db: SupabaseClient,
  id: string,
  patch: Record<string, string | number | null>,
): Promise<AdvanceDto | null> {
  const { data, error } = await db
    .from(TABLE).update(patch).eq('id', id).is('deleted_at', null).select(SELECT).maybeSingle();
  if (error) throw fromSupabaseError(error);
  return data ? mapRow(data as unknown as DbAdvanceRow) : null;
}

/** Advances and non-cancelled salary rows for the monthly totals. Kept as two separate lists. */
export async function getMonthlyRows(
  db: SupabaseClient,
  query: Omit<AdvanceListQuery, 'page' | 'pageSize'>,
) {
  const salaryQuery = () => {
    let salary = db
      .from('salary_records')
      .select('period_month,amount_paise,employee:employees!employee_id!inner(id,name,employee_code,designation)')
      .neq('status', 'CANCELLED');
    if (query.employeeId) salary = salary.eq('employee_id', query.employeeId);
    if (query.fromMonth) salary = salary.gte('period_month', query.fromMonth);
    if (query.toMonth) salary = salary.lte('period_month', query.toMonth);
    if (query.q) salary = salary.ilike('employee.name', `%${escapeLike(query.q)}%`);
    return salary;
  };

  const [salary, advances] = await Promise.all([
    readAll<{ period_month: string; amount_paise: number; employee: DbEmployee }>((start, end) =>
      salaryQuery().order('period_month', { ascending: false }).order('id').range(start, end)),
    readAll<DbAdvanceRow>((start, end) =>
      applyFilters(db.from(TABLE).select(SELECT).is('deleted_at', null), query)
        .order('advance_date', { ascending: false }).order('id').range(start, end)),
  ]);

  return {
    salary: salary.rows,
    advances: advances.rows.map(mapRow),
    approximate: salary.approximate || advances.approximate,
  };
}
