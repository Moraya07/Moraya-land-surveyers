
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ExpenseCategory, VerificationStatus } from '../../types/env';
import { AppError, fromSupabaseError } from '../../lib/errors';
import { categoriesFromRow } from '../../lib/categories';
import type { WorkEntryListQuery } from './schemas';

type DbRecord = Record<string, unknown>;

export interface ActorRef {
  id: string;
  name: string;
}

export interface WorkEntryListItem {
  id: string;
  entryNo: string;
  workDate: string;
  workTime: string;
  status: VerificationStatus;
  site: {
    id: string;
    name: string;
    clientName: string;
  };
  surveyor: {
    id: string;
    name: string;
    employeeCode: string;
  };
  assistant: {
    id: string;
    name: string;
    employeeCode: string;
  } | null;
  expense: {
    id: string;
    expenseNo: string;
    amountPaise: number;
    /** Primary (first) category, kept for older clients. */
    category: string;
    categories: ExpenseCategory[];
    status: VerificationStatus;
  } | null;
  remarks: string | null;
  version: number;
  reviewReason: string | null;
  submittedAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
  /** Set when an admin edited the entry in Approvals (last edit). */
  editedBy: { id: string; name: string } | null;
  editedAt: string | null;
}

export interface WorkEntryVersion {
  version: number;
  action: string;
  actorName: string | null;
  reason: string | null;
  snapshot: object;
  createdAt: string;
}

export interface WorkEntryDetail extends WorkEntryListItem {
  verifiedBy: ActorRef | null;
  versions: WorkEntryVersion[];
}

export interface WorkEntryListResult {
  rows: WorkEntryListItem[];
  total: number;
}

const WORK_ENTRY_SELECT =
  '*, site:sites!site_id(id,name,client_name), surveyor:employees!surveyor_id(id,name,employee_code), assistant:employees!assistant_id(id,name,employee_code), expense:expenses(id,expense_no,amount_paise,category,categories,status), edited_by_emp:employees!edited_by(id,name)';

function asRecord(value: unknown): DbRecord {
  if (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  ) {
    return value as DbRecord;
  }

  return {};
}

function asRelation(value: unknown): DbRecord | null {
  if (Array.isArray(value)) {
    return value.length > 0 ? asRecord(value[0]) : null;
  }

  if (typeof value === 'object' && value !== null) {
    return asRecord(value);
  }

  return null;
}

function requiredString(
  record: DbRecord,
  key: string,
): string {
  const value = record[key];

  if (typeof value !== 'string') {
    throw AppError.internal();
  }

  return value;
}

function nullableString(
  record: DbRecord,
  key: string,
): string | null {
  const value = record[key];
  return typeof value === 'string' ? value : null;
}

function requiredNumber(
  record: DbRecord,
  key: string,
): number {
  const value = record[key];

  if (typeof value !== 'number') {
    throw AppError.internal();
  }

  return value;
}

function requiredObject(
  record: DbRecord,
  key: string,
): DbRecord {
  const value = record[key];

  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value)
  ) {
    throw AppError.internal();
  }

  return value as DbRecord;
}

function mapExpense(value: unknown): WorkEntryListItem['expense'] {
  const expense = asRelation(value);

  if (!expense) {
    return null;
  }

  return {
    id: requiredString(expense, 'id'),
    expenseNo: requiredString(expense, 'expense_no'),
    amountPaise: requiredNumber(expense, 'amount_paise'),
    category: categoriesFromRow(expense)[0] ?? 'OTHER',
    categories: categoriesFromRow(expense),
    status: requiredString(expense, 'status') as VerificationStatus,
  };
}

function mapEditor(value: unknown): { id: string; name: string } | null {
  const editor = asRelation(value);

  if (!editor || typeof editor.id !== 'string' || typeof editor.name !== 'string') {
    return null;
  }

  return { id: editor.id, name: editor.name };
}

/**
 * Maps one work_entries row and its PostgREST embeds
 * into the documented WorkEntryListItem response shape.
 */
export function mapWorkEntryRow(value: unknown): WorkEntryListItem {
  const row = asRecord(value);

  const site = requiredObject(row, 'site');
  const surveyor = requiredObject(row, 'surveyor');
  const assistant = asRelation(row.assistant);

  const rawWorkTime = requiredString(row, 'work_time');

  return {
    id: requiredString(row, 'id'),
    entryNo: requiredString(row, 'entry_no'),
    workDate: requiredString(row, 'work_date'),
    workTime: rawWorkTime.slice(0, 5),
    status: requiredString(row, 'status') as VerificationStatus,

    site: {
      id: requiredString(site, 'id'),
      name: requiredString(site, 'name'),
      clientName: requiredString(site, 'client_name'),
    },

    surveyor: {
      id: requiredString(surveyor, 'id'),
      name: requiredString(surveyor, 'name'),
      employeeCode: requiredString(surveyor, 'employee_code'),
    },

    assistant: assistant
      ? {
          id: requiredString(assistant, 'id'),
          name: requiredString(assistant, 'name'),
          employeeCode: requiredString(assistant, 'employee_code'),
        }
      : null,

    expense: mapExpense(row.expense),

    remarks: nullableString(row, 'remarks'),
    version: requiredNumber(row, 'version'),
    reviewReason: nullableString(row, 'review_reason'),
    submittedAt: nullableString(row, 'submitted_at'),
    verifiedAt: nullableString(row, 'verified_at'),
    createdAt: requiredString(row, 'created_at'),
    editedBy: mapEditor(row.edited_by_emp),
    editedAt: nullableString(row, 'edited_at'),
  };
}

function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function getSortColumn(
  sort: string,
): { column: string; ascending: boolean } {
  const [field, direction] = sort.split(':');

  const columns: Record<string, string> = {
    workDate: 'work_date',
    entryNo: 'entry_no',
    createdAt: 'created_at',
    status: 'status',
  };

  const column = field ? columns[field] : undefined;

  if (!column) {
    return {
      column: 'work_date',
      ascending: false,
    };
  }

  return {
    column,
    ascending: direction === 'asc',
  };
}

export async function listWorkEntryRows(
  db: SupabaseClient,
  input: WorkEntryListQuery & {
    page: number;
    pageSize: number;
    sort: string;
  },
): Promise<WorkEntryListResult> {
  const from = (input.page - 1) * input.pageSize;
  const to = from + input.pageSize - 1;

  let query = db
    .from('work_entries')
    .select(WORK_ENTRY_SELECT, { count: 'exact' })
    .neq('status', 'DRAFT');

  if (input.status) {
    query = query.eq('status', input.status);
  }

  if (input.siteId) {
    query = query.eq('site_id', input.siteId);
  }

  if (input.employeeId) {
    query = query.eq('surveyor_id', input.employeeId);
  }

  if (input.assistantId) {
    query = query.eq('assistant_id', input.assistantId);
  }

  if (input.from) {
    query = query.gte('work_date', input.from);
  }

  if (input.to) {
    query = query.lte('work_date', input.to);
  }

  if (input.q) {
    query = query.ilike(
      'entry_no',
      `%${escapeIlike(input.q)}%`,
    );
  }

  const sort = getSortColumn(input.sort);

  query = query
    .order(sort.column, { ascending: sort.ascending });

  if (input.sort === 'workDate:desc' || !input.sort) {
    query = query.order('created_at', { ascending: false });
  }

  const { data, error, count } = await query.range(from, to);

  if (error) {
    throw fromSupabaseError(error);
  }

  const rows = (data ?? []).map((row) =>
    mapWorkEntryRow(row),
  );

  return {
    rows,
    total: count ?? 0,
  };
}

export async function getWorkEntryRowById(
  db: SupabaseClient,
  id: string,
): Promise<DbRecord | null> {
  const { data, error } = await db
    .from('work_entries')
    .select(WORK_ENTRY_SELECT)
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    return null;
  }

  return asRecord(data);
}

export async function getWorkEntryVersionRows(
  db: SupabaseClient,
  workEntryId: string,
): Promise<DbRecord[]> {
  const { data, error } = await db
    .from('work_entry_versions')
    .select('version,action,snapshot,actor_id,reason,created_at')
    .eq('work_entry_id', workEntryId)
    .order('version', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    throw fromSupabaseError(error);
  }

  return (data ?? []).map((row) => asRecord(row));
}

export async function getEmployeeNames(
  db: SupabaseClient,
  employeeIds: string[],
): Promise<Map<string, string>> {
  const uniqueIds = [...new Set(employeeIds.filter(Boolean))];

  if (uniqueIds.length === 0) {
    return new Map();
  }

  const { data, error } = await db
    .from('employees')
    .select('id,name')
    .in('id', uniqueIds);

  if (error) {
    throw fromSupabaseError(error);
  }

  const names = new Map<string, string>();

  for (const value of data ?? []) {
    const row = asRecord(value);
    const id = row.id;
    const name = row.name;

    if (typeof id === 'string' && typeof name === 'string') {
      names.set(id, name);
    }
  }

  return names;
}

export function mapWorkEntryVersion(
  value: unknown,
  actorNames: Map<string, string>,
): WorkEntryVersion {
  const row = asRecord(value);
  const actorId = nullableString(row, 'actor_id');
  const rawSnapshot = row.snapshot;

  return {
    version: requiredNumber(row, 'version'),
    action: requiredString(row, 'action'),
    actorName: actorId ? actorNames.get(actorId) ?? null : null,
    reason: nullableString(row, 'reason'),
    snapshot:
      typeof rawSnapshot === 'object' && rawSnapshot !== null
        ? rawSnapshot
        : {},
    createdAt: requiredString(row, 'created_at'),
  };
}
