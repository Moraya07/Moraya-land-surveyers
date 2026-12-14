
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SalaryStatus } from '../../types/env';
import { AppError, fromSupabaseError } from '../../lib/errors';
import { todayIST } from '../../lib/dates';
import type { SalaryListQuery } from './schemas';
import { buildSalarySummary, type SalarySummary, type SummaryRow } from './summary';

export interface SalaryDto {
  id: string;
  employee: {
    id: string;
    name: string;
    employeeCode: string;
    designation: string;
  };
  periodMonth: string;
  amountPaise: number;
  paidAmountPaise: number;
  pendingPaise: number;
  creditedDate: string | null;
  status: SalaryStatus;
  remarks: string | null;
  cancelReason: string | null;
  createdAt: string;
}

export type SalaryRecord = SalaryDto;

export interface SalaryTotals {
  amountPaise: number;
  paidPaise: number;
  pendingPaise: number;
}

export interface SalaryListResult {
  rows: SalaryDto[];
  total: number;
  totals: SalaryTotals;
  /** Overall and Monthly Total / Paid / Pending for the cards (U7). */
  summary: SalarySummary;
  totalsApproximate: boolean;
}

export interface SalaryAuditItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  actor: {
    id: string;
    name: string;
  } | null;
  oldValue: unknown;
  newValue: unknown;
  reason: string | null;
  createdAt: string;
}

interface DbEmployee {
  id: string;
  name: string;
  employee_code: string;
  designation: string;
}

interface DbSalaryRow {
  id: string;
  employee_id: string;
  period_month: string;
  amount_paise: number;
  paid_amount_paise: number;
  credited_date: string | null;
  status: SalaryStatus;
  remarks: string | null;
  cancel_reason: string | null;
  created_at: string;
  employee: DbEmployee | null;
}

interface DbSalaryTotalRow {
  amount_paise: number;
  paid_amount_paise: number;
  status: SalaryStatus;
}

interface DbAuditRow {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  actor_id: string | null;
  old_value: unknown;
  new_value: unknown;
  reason: string | null;
  created_at: string;
}

interface DbActorRow {
  id: string;
  name: string;
}

const SALARY_SELECT =
  '*, employee:employees!employee_id!inner(id,name,employee_code,designation)';

const SORT_COLUMNS: Record<
  SalaryListQuery['sort'],
  { column: string; ascending: boolean }
> = {
  'periodMonth:asc': { column: 'period_month', ascending: true },
  'periodMonth:desc': { column: 'period_month', ascending: false },
  'amountPaise:asc': { column: 'amount_paise', ascending: true },
  'amountPaise:desc': { column: 'amount_paise', ascending: false },
  'createdAt:asc': { column: 'created_at', ascending: true },
  'createdAt:desc': { column: 'created_at', ascending: false },
};

function escapeLike(value: string): string {
  return value.replace(/[%_]/g, '\\$&');
}

function mapSalaryRow(row: DbSalaryRow): SalaryRecord {
  if (!row.employee) {
    throw AppError.internal();
  }

  const amountPaise = Number(row.amount_paise);
  const paidAmountPaise = Number(row.paid_amount_paise);

  return {
    id: row.id,
    employee: {
      id: row.employee.id,
      name: row.employee.name,
      employeeCode: row.employee.employee_code,
      designation: row.employee.designation,
    },
    periodMonth: row.period_month,
    amountPaise,
    paidAmountPaise,
    pendingPaise:
      row.status === 'CANCELLED'
        ? 0
        : amountPaise - paidAmountPaise,
    creditedDate: row.credited_date,
    status: row.status,
    remarks: row.remarks,
    cancelReason: row.cancel_reason,
    createdAt: row.created_at,
  };
}

export function toSalaryDto(salary: SalaryRecord): SalaryDto {
  return {
    id: salary.id,
    employee: {
      id: salary.employee.id,
      name: salary.employee.name,
      employeeCode: salary.employee.employeeCode,
      designation: salary.employee.designation,
    },
    periodMonth: salary.periodMonth,
    amountPaise: salary.amountPaise,
    paidAmountPaise: salary.paidAmountPaise,
    pendingPaise: salary.pendingPaise,
    creditedDate: salary.creditedDate,
    status: salary.status,
    remarks: salary.remarks,
    cancelReason: salary.cancelReason,
    createdAt: salary.createdAt,
  };
}

export async function listSalaryRows(
  db: SupabaseClient,
  query: SalaryListQuery,
): Promise<SalaryListResult> {
  const sort = SORT_COLUMNS[query.sort];
  const from = (query.page - 1) * query.pageSize;
  const to = from + query.pageSize - 1;

  let listQuery = db
    .from('salary_records')
    .select(SALARY_SELECT, { count: 'exact' });

  let totalsQuery = db
    .from('salary_records')
    .select(
      'amount_paise,paid_amount_paise,status',
      { count: 'exact' },
    );

  if (query.employeeId) {
    listQuery = listQuery.eq('employee_id', query.employeeId);
    totalsQuery = totalsQuery.eq('employee_id', query.employeeId);
  }

  if (query.status) {
    listQuery = listQuery.eq('status', query.status);
    totalsQuery = totalsQuery.eq('status', query.status);
  }

  if (query.periodMonth) {
    listQuery = listQuery.eq('period_month', query.periodMonth);
    totalsQuery = totalsQuery.eq('period_month', query.periodMonth);
  }

  if (query.fromMonth) {
    listQuery = listQuery.gte('period_month', query.fromMonth);
    totalsQuery = totalsQuery.gte('period_month', query.fromMonth);
  }

  if (query.toMonth) {
    listQuery = listQuery.lte('period_month', query.toMonth);
    totalsQuery = totalsQuery.lte('period_month', query.toMonth);
  }

  let nameIds: string[] | null = null;

  if (query.q) {
    const search = `%${escapeLike(query.q)}%`;
    nameIds = await findEmployeeIdsByName(db, search);
    listQuery = listQuery.ilike('employee.name', search);
    totalsQuery = totalsQuery.in('employee_id', nameIds);
  }

  listQuery = listQuery
    .order(sort.column, { ascending: sort.ascending })
    .order('created_at', { ascending: false })
    // Records made together share created_at; this keeps the pages stable.
    .order('id')
    .range(from, to);

  totalsQuery = totalsQuery
    .neq('status', 'CANCELLED')
    .range(0, 4999);

  const [listResult, totalsResult, summaryRows] = await Promise.all([
    listQuery,
    totalsQuery,
    readSummaryRows(db, query, nameIds),
  ]);

  if (listResult.error) {
    throw fromSupabaseError(listResult.error);
  }

  if (totalsResult.error) {
    throw fromSupabaseError(totalsResult.error);
  }

  const totalRows = (totalsResult.data ?? []) as unknown as DbSalaryTotalRow[];

  let amountPaise = 0;
  let paidPaise = 0;
  let pendingPaise = 0;

  for (const row of totalRows) {
    const amount = Number(row.amount_paise);
    const paid = Number(row.paid_amount_paise);

    amountPaise += amount;
    paidPaise += paid;
    pendingPaise += amount - paid;
  }

  return {
    rows: ((listResult.data ?? []) as unknown as DbSalaryRow[])
      .map(mapSalaryRow)
      .map(toSalaryDto),
    total: listResult.count ?? 0,
    totals: {
      amountPaise,
      paidPaise,
      pendingPaise,
    },
    summary: buildSalarySummary(
      summaryRows.rows,
      query,
      todayIST().slice(0, 7),
    ),
    totalsApproximate:
      (totalsResult.count ?? 0) > 5000 || summaryRows.approximate,
  };
}

/** Rows read at most for the Overall / Monthly cards. */
const SUMMARY_ROW_CAP = 5000;

/**
 * Every non-cancelled record that matches the employee, status and search
 * filters. The month filters are left out on purpose: the cards need all
 * months to give the Overall figure and the Monthly figure from one read.
 */
async function readSummaryRows(
  db: SupabaseClient,
  query: SalaryListQuery,
  nameIds: string[] | null,
): Promise<{ rows: SummaryRow[]; approximate: boolean }> {
  const rows: SummaryRow[] = [];

  for (let from = 0; from < SUMMARY_ROW_CAP; from += 1000) {
    let builder = db
      .from('salary_records')
      .select('period_month,amount_paise,paid_amount_paise')
      .neq('status', 'CANCELLED');

    if (query.employeeId) builder = builder.eq('employee_id', query.employeeId);
    if (query.status) builder = builder.eq('status', query.status);
    if (nameIds) builder = builder.in('employee_id', nameIds);

    const { data, error } = await builder.order('id').range(from, from + 999);
    if (error) throw fromSupabaseError(error);

    const page = (data ?? []) as unknown as SummaryRow[];
    rows.push(...page);
    if (page.length < 1000) return { rows, approximate: false };
  }

  return { rows, approximate: true };
}

async function findEmployeeIdsByName(
  db: SupabaseClient,
  search: string,
): Promise<string[]> {
  const { data, error } = await db
    .from('employees')
    .select('id')
    .ilike('name', search)
    .limit(5000);

  if (error) {
    throw fromSupabaseError(error);
  }

  return (data ?? []).map((row) => row.id);
}

export async function getSalaryRowById(
  db: SupabaseClient,
  id: string,
): Promise<SalaryRecord | null> {
  const { data, error } = await db
    .from('salary_records')
    .select(SALARY_SELECT)
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    return null;
  }

  return mapSalaryRow(data as unknown as DbSalaryRow);
}

export async function getEmployeeForSalary(
  db: SupabaseClient,
  employeeId: string,
): Promise<{
  id: string;
  name: string;
  employeeCode: string;
  designation: string;
} | null> {
  const { data, error } = await db
    .from('employees')
    .select('id,name,employee_code,designation')
    .eq('id', employeeId)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    return null;
  }

  return {
    id: data.id,
    name: data.name,
    employeeCode: data.employee_code,
    designation: data.designation,
  };
}

export interface CreateSalaryRecordInput {
  employeeId: string;
  periodMonth: string;
  amountPaise: number;
  paidAmountPaise: number;
  creditedDate: string | null;
  status: SalaryStatus;
  remarks: string | null;
  createdBy: string;
}

export async function insertSalaryRow(
  db: SupabaseClient,
  input: CreateSalaryRecordInput,
): Promise<SalaryRecord> {
  const { data, error } = await db
    .from('salary_records')
    .insert({
      employee_id: input.employeeId,
      period_month: input.periodMonth,
      amount_paise: input.amountPaise,
      paid_amount_paise: input.paidAmountPaise,
      credited_date: input.creditedDate,
      status: input.status,
      remarks: input.remarks,
      created_by: input.createdBy,
    })
    .select(SALARY_SELECT)
    .single();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    throw AppError.internal();
  }

  return mapSalaryRow(data as unknown as DbSalaryRow);
}

export interface UpdateSalaryRecordInput {
  amountPaise: number;
  paidAmountPaise: number;
  creditedDate: string | null;
  status: SalaryStatus;
  remarks: string | null;
}

export async function updateSalaryRow(
  db: SupabaseClient,
  id: string,
  input: UpdateSalaryRecordInput,
): Promise<SalaryRecord | null> {
  const { data, error } = await db
    .from('salary_records')
    .update({
      amount_paise: input.amountPaise,
      paid_amount_paise: input.paidAmountPaise,
      credited_date: input.creditedDate,
      status: input.status,
      remarks: input.remarks,
    })
    .eq('id', id)
    .neq('status', 'CANCELLED')
    .select(SALARY_SELECT)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    return null;
  }

  return mapSalaryRow(data as unknown as DbSalaryRow);
}

export async function cancelSalaryRow(
  db: SupabaseClient,
  id: string,
  reason: string,
): Promise<SalaryRecord | null> {
  const { data, error } = await db
    .from('salary_records')
    .update({
      status: 'CANCELLED',
      cancel_reason: reason,
    })
    .eq('id', id)
    .neq('status', 'CANCELLED')
    .select(SALARY_SELECT)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    return null;
  }

  return mapSalaryRow(data as unknown as DbSalaryRow);
}

export async function getSalaryAuditRows(
  db: SupabaseClient,
  salaryId: string,
): Promise<SalaryAuditItem[]> {
  const { data, error } = await db
    .from('audit_logs')
    .select(
      'id,action,entity_type,entity_id,summary,actor_id,old_value,new_value,reason,created_at',
    )
    .eq('entity_type', 'SALARY')
    .eq('entity_id', salaryId)
    .order('created_at', { ascending: false });

  if (error) {
    throw fromSupabaseError(error);
  }

  const rows = (data ?? []) as unknown as DbAuditRow[];
  const actorIds = [
    ...new Set(
      rows
        .map((row) => row.actor_id)
        .filter((id): id is string => id !== null),
    ),
  ];

  let actors: DbActorRow[] = [];

  if (actorIds.length > 0) {
    const actorResult = await db
      .from('employees')
      .select('id,name')
      .in('id', actorIds);

    if (actorResult.error) {
      throw fromSupabaseError(actorResult.error);
    }

    actors = (actorResult.data ?? []) as DbActorRow[];
  }

  const actorMap = new Map(
    actors.map((actor) => [
      actor.id,
      { id: actor.id, name: actor.name },
    ]),
  );

  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    summary: row.summary,
    actor: row.actor_id
      ? actorMap.get(row.actor_id) ?? null
      : null,
    oldValue: row.old_value,
    newValue: row.new_value,
    reason: row.reason,
    createdAt: row.created_at,
  }));
}
