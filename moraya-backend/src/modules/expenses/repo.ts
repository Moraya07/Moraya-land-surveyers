
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ExpenseCategory, VerificationStatus } from '../../types/env';
import { AppError, fromSupabaseError } from '../../lib/errors';
import { categoriesFromRow, resolveCategoryFilter } from '../../lib/categories';
import type { ExpenseListQuery } from './schemas';

export interface ExpenseListItem {
  id: string;
  expenseNo: string;
  workEntryId: string;
  workEntryNo: string;
  expenseDate: string;
  amountPaise: number;
  /** Primary (first) category, kept for older clients. */
  category: ExpenseCategory;
  categories: ExpenseCategory[];
  remarks: string | null;
  status: VerificationStatus;
  voidReason: string | null;
  employee: {
    id: string;
    name: string;
    employeeCode: string;
  };
  site: {
    id: string;
    name: string;
  };
  verifiedAt: string | null;
  createdAt: string;
}

export interface ExpenseRecord extends ExpenseListItem {
  workEntry: {
    id: string;
    entryNo: string;
    workDate: string;
    status: VerificationStatus;
  };
}

export interface ExpenseTotals {
  verifiedPaise: number;
  pendingPaise: number;
  cancelledPaise: number;
}

export interface ExpenseListResult {
  rows: ExpenseListItem[];
  total: number;
  totals: ExpenseTotals;
  totalsApproximate: boolean;
}

export interface ExpenseAuditItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  actor: { id: string; name: string } | null;
  oldValue: unknown;
  newValue: unknown;
  reason: string | null;
  createdAt: string;
}

export interface ExpenseDetail extends ExpenseListItem {
  workEntry: {
    id: string;
    entryNo: string;
    workDate: string;
    status: VerificationStatus;
  };
  history: ExpenseAuditItem[];
}

const EXPENSE_SELECT =
  '*, work_entry:work_entries!work_entry_id(id,entry_no,work_date,status), employee:employees!employee_id(id,name,employee_code), site:sites!site_id(id,name)';

interface RelationEmployee {
  id: string;
  name: string;
  employee_code: string;
}

interface RelationSite {
  id: string;
  name: string;
}

interface RelationWorkEntry {
  id: string;
  entry_no: string;
  work_date: string;
  status: VerificationStatus;
}

interface ExpenseDbRow {
  id: string;
  expense_no: string;
  work_entry_id: string;
  expense_date: string;
  amount_paise: number;
  category: ExpenseCategory;
  categories?: ExpenseCategory[] | null;
  remarks: string | null;
  status: VerificationStatus;
  void_reason: string | null;
  verified_at: string | null;
  created_at: string;
  employee: RelationEmployee | RelationEmployee[] | null;
  site: RelationSite | RelationSite[] | null;
  work_entry: RelationWorkEntry | RelationWorkEntry[] | null;
}

interface AuditDbRow {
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

function firstRelation<T>(
  relation: T | T[] | null | undefined,
): T | null {
  if (Array.isArray(relation)) {
    return relation[0] ?? null;
  }

  return relation ?? null;
}

export function mapExpenseRow(row: ExpenseDbRow): ExpenseRecord {
  const employee = firstRelation(row.employee);
  const site = firstRelation(row.site);
  const workEntry = firstRelation(row.work_entry);

  if (!employee || !site || !workEntry) {
    throw AppError.internal();
  }

  return {
    id: row.id,
    expenseNo: row.expense_no,
    workEntryId: row.work_entry_id,
    workEntryNo: workEntry.entry_no,
    expenseDate: row.expense_date,
    amountPaise: Number(row.amount_paise),
    category: categoriesFromRow(row)[0] ?? row.category,
    categories: categoriesFromRow(row),
    remarks: row.remarks,
    status: row.status,
    voidReason: row.void_reason,
    employee: {
      id: employee.id,
      name: employee.name,
      employeeCode: employee.employee_code,
    },
    site: {
      id: site.id,
      name: site.name,
    },
    verifiedAt: row.verified_at,
    createdAt: row.created_at,
    workEntry: {
      id: workEntry.id,
      entryNo: workEntry.entry_no,
      workDate: workEntry.work_date,
      status: workEntry.status,
    },
  };
}

export function toExpenseListItem(
  record: ExpenseRecord,
): ExpenseListItem {
  const {
    workEntry: _workEntry,
    ...expense
  } = record;

  return expense;
}

function escapeIlike(value: string): string {
  return value.replace(/[%_\\]/g, '\\$&');
}

function getSortColumn(sort: ExpenseListQuery['sort']): {
  column: string;
  ascending: boolean;
} {
  const [field, direction] = sort.split(':');

  const columns: Record<string, string> = {
    expenseDate: 'expense_date',
    amountPaise: 'amount_paise',
    createdAt: 'created_at',
    status: 'status',
  };

  return {
    column: columns[field ?? 'expenseDate'] ?? 'expense_date',
    ascending: direction === 'asc',
  };
}

export async function listExpenseRows(
  db: SupabaseClient,
  query: ExpenseListQuery,
): Promise<ExpenseListResult> {
  const from = (query.page - 1) * query.pageSize;
  const to = from + query.pageSize - 1;
  const search = query.q ? `%${escapeIlike(query.q)}%` : null;
  const sort = getSortColumn(query.sort);

  let listQuery = db
    .from('expenses')
    .select(EXPENSE_SELECT, { count: 'exact' })
    .neq('status', 'DRAFT');

  let totalsQuery = db
    .from('expenses')
    .select('amount_paise,status', { count: 'exact' })
    .neq('status', 'DRAFT');

  if (query.status) {
    listQuery = listQuery.eq('status', query.status);
    totalsQuery = totalsQuery.eq('status', query.status);
  }

  if (query.siteId) {
    listQuery = listQuery.eq('site_id', query.siteId);
    totalsQuery = totalsQuery.eq('site_id', query.siteId);
  }

  if (query.employeeId) {
    listQuery = listQuery.eq('employee_id', query.employeeId);
    totalsQuery = totalsQuery.eq('employee_id', query.employeeId);
  }

  // Match if ANY of the expense's categories is selected. One row per
  // expense, so totals never count an expense twice.
  const categoryFilter = resolveCategoryFilter(query);

  if (categoryFilter) {
    listQuery = listQuery.overlaps('categories', categoryFilter);
    totalsQuery = totalsQuery.overlaps('categories', categoryFilter);
  }

  if (query.from) {
    listQuery = listQuery.gte('expense_date', query.from);
    totalsQuery = totalsQuery.gte('expense_date', query.from);
  }

  if (query.to) {
    listQuery = listQuery.lte('expense_date', query.to);
    totalsQuery = totalsQuery.lte('expense_date', query.to);
  }

  if (search) {
    listQuery = listQuery.ilike('expense_no', search);
    totalsQuery = totalsQuery.ilike('expense_no', search);
  }

  const [listResult, totalsResult] = await Promise.all([
    listQuery
      .order(sort.column, { ascending: sort.ascending })
      .range(from, to),
    totalsQuery.range(0, 4999),
  ]);

  if (listResult.error) {
    throw fromSupabaseError(listResult.error);
  }

  if (totalsResult.error) {
    throw fromSupabaseError(totalsResult.error);
  }

  const rows = (listResult.data ?? []).map((row) =>
    mapExpenseRow(row as unknown as ExpenseDbRow),
  );

  const total = listResult.count ?? 0;
  const totalsRows = totalsResult.data ?? [];

  const totals: ExpenseTotals = {
    verifiedPaise: 0,
    pendingPaise: 0,
    cancelledPaise: 0,
  };

  for (const row of totalsRows) {
    const amount = Number(row.amount_paise);

    if (row.status === 'VERIFIED') {
      totals.verifiedPaise += amount;
    } else if (
      row.status === 'PENDING_VERIFICATION' ||
      row.status === 'CHANGES_REQUESTED'
    ) {
      totals.pendingPaise += amount;
    } else if (
      row.status === 'CANCELLED' ||
      row.status === 'REJECTED'
    ) {
      totals.cancelledPaise += amount;
    }
  }

  return {
    rows: rows.map(toExpenseListItem),
    total,
    totals,
    totalsApproximate: (totalsResult.count ?? 0) > 5000,
  };
}

export async function getExpenseRowById(
  db: SupabaseClient,
  id: string,
): Promise<ExpenseRecord | null> {
  const { data, error } = await db
    .from('expenses')
    .select(EXPENSE_SELECT)
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    return null;
  }

  return mapExpenseRow(data as unknown as ExpenseDbRow);
}

export async function getExpenseAuditRows(
  db: SupabaseClient,
  expenseId: string,
): Promise<ExpenseAuditItem[]> {
  const { data, error } = await db
    .from('audit_logs')
    .select(
      'id,action,entity_type,entity_id,summary,actor_id,old_value,new_value,reason,created_at',
    )
    .eq('entity_type', 'EXPENSE')
    .eq('entity_id', expenseId)
    .order('created_at', { ascending: false });

  if (error) {
    throw fromSupabaseError(error);
  }

  const rows = (data ?? []) as unknown as AuditDbRow[];
  const actorIds = [...new Set(
    rows
      .map((row) => row.actor_id)
      .filter((id): id is string => id !== null),
  )];

  const actorNames = new Map<string, string>();

  if (actorIds.length > 0) {
    const actorResult = await db
      .from('employees')
      .select('id,name')
      .in('id', actorIds);

    if (actorResult.error) {
      throw fromSupabaseError(actorResult.error);
    }

    for (const actor of actorResult.data ?? []) {
      actorNames.set(actor.id, actor.name);
    }
  }

  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    summary: row.summary,
    actor: row.actor_id
      ? {
          id: row.actor_id,
          name: actorNames.get(row.actor_id) ?? 'Unknown',
        }
      : null,
    oldValue: row.old_value,
    newValue: row.new_value,
    reason: row.reason,
    createdAt: row.created_at,
  }));
}

export async function updateExpenseVoid(
  db: SupabaseClient,
  id: string,
  reason: string,
): Promise<ExpenseRecord | null> {
  const { data, error } = await db
    .from('expenses')
    .update({
      status: 'CANCELLED',
      void_reason: reason,
    })
    .eq('id', id)
    .in('status', ['VERIFIED', 'PENDING_VERIFICATION'])
    .select(EXPENSE_SELECT)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    return null;
  }

  return mapExpenseRow(data as unknown as ExpenseDbRow);
}
