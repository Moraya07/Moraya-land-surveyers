
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ExpenseCategory, VerificationStatus } from '../../types/env';
import { AppError, fromSupabaseError } from '../../lib/errors';
import { categoriesFromRow } from '../../lib/categories';
import type { VerificationQueueQuery } from './schemas';

type DbRecord = Record<string, unknown>;

export interface VerificationQueueItem extends WorkEntryListItem {
  canVerify: boolean;
}

export interface VerificationQueueResult {
  rows: VerificationQueueItem[];
  total: number;
}

export interface ReviewEntry {
  id: string;
  entryNo: string;
  status: VerificationStatus;
  surveyorId: string;
  createdBy: string | null;
  surveyorName: string;
  siteName: string;
  siteId: string;
  workDate: string;
}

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

// Local copies of the work-entry shapes: modules never import from other modules.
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

const WORK_ENTRY_SELECT =
  '*, site:sites!site_id(id,name,client_name), surveyor:employees!surveyor_id(id,name,employee_code), assistant:employees!assistant_id(id,name,employee_code), expense:expenses(id,expense_no,amount_paise,category,categories,status), edited_by_emp:employees!edited_by(id,name)';

async function fetchWorkEntryRow(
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

  return data ? asRecord(data) : null;
}

async function fetchWorkEntryVersionRows(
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

export async function getWorkEntryDetail(
  db: SupabaseClient,
  id: string,
): Promise<WorkEntryDetail> {
  const row = await fetchWorkEntryRow(db, id);

  if (!row || row.status === 'DRAFT') {
    throw AppError.notFound('Work entry');
  }

  const versionRows = await fetchWorkEntryVersionRows(db, id);

  const verifiedById =
    typeof row.verified_by === 'string'
      ? row.verified_by
      : null;

  const versionActorIds = versionRows
    .map((version) => version.actor_id)
    .filter(
      (actorId): actorId is string =>
        typeof actorId === 'string',
    );

  const actorIds = [
    ...(verifiedById ? [verifiedById] : []),
    ...versionActorIds,
  ];

  // Resolve all actor names in one query.
  const actorNames = await getEmployeeNames(db, actorIds);

  const listItem = mapWorkEntryRow(row);

  let verifiedBy: ActorRef | null = null;

  if (verifiedById) {
    const name = actorNames.get(verifiedById);

    if (name) {
      verifiedBy = {
        id: verifiedById,
        name,
      };
    }
  }

  return {
    ...listItem,
    verifiedBy,
    versions: versionRows.map((version) =>
      mapWorkEntryVersion(version, actorNames),
    ),
  };
}

const VERIFICATION_SELECT =
  '*, site:sites!site_id(id,name,client_name), surveyor:employees!surveyor_id(id,name,employee_code), assistant:employees!assistant_id(id,name,employee_code), expense:expenses(id,expense_no,amount_paise,category,categories,status), edited_by_emp:employees!edited_by(id,name)';

export async function listPendingVerificationRows(
  db: SupabaseClient,
  filters: VerificationQueueQuery,
): Promise<VerificationQueueResult> {
  const from = (filters.page - 1) * filters.pageSize;
  const to = from + filters.pageSize - 1;

  let query = db
    .from('work_entries')
    .select(VERIFICATION_SELECT, { count: 'exact' })
    .eq('status', 'PENDING_VERIFICATION');

  if (filters.siteId) {
    query = query.eq('site_id', filters.siteId);
  }

  if (filters.employeeId) {
    query = query.eq('surveyor_id', filters.employeeId);
  }

  if (filters.from) {
    query = query.gte('work_date', filters.from);
  }

  if (filters.to) {
    query = query.lte('work_date', filters.to);
  }

  const { data, error, count } = await query
    .order('submitted_at', { ascending: true })
    .range(from, to);

  if (error) {
    throw fromSupabaseError(error);
  }

  const rows = (data ?? []).map((value) => {
    // Admins may review any entry, including their own.
    return {
      ...mapWorkEntryRow(asRecord(value)),
      canVerify: true,
    };
  });

  return {
    rows,
    total: count ?? 0,
  };
}

export async function getReviewEntryById(
  db: SupabaseClient,
  id: string,
): Promise<ReviewEntry | null> {
  const { data, error } = await db
    .from('work_entries')
    .select(
      'id,entry_no,status,surveyor_id,created_by,site_id,work_date,surveyor:employees!surveyor_id(name),site:sites!site_id(name)',
    )
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    return null;
  }

  const row = asRecord(data);
  const surveyor = asRelation(row.surveyor);
  const site = asRelation(row.site);

  if (!surveyor || !site) {
    throw AppError.internal();
  }

  return {
    id: requiredString(row, 'id'),
    entryNo: requiredString(row, 'entry_no'),
    status: requiredString(row, 'status') as VerificationStatus,
    surveyorId: requiredString(row, 'surveyor_id'),
    createdBy: nullableString(row, 'created_by'),
    surveyorName: requiredString(surveyor, 'name'),
    siteName: requiredString(site, 'name'),
    siteId: requiredString(row, 'site_id'),
    workDate: requiredString(row, 'work_date'),
  };
}

export async function transitionWorkEntry(
  db: SupabaseClient,
  input: {
    workEntryId: string;
    actorId: string;
    action: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT' | 'CANCEL';
    reason: string | null;
  },
): Promise<void> {
  const { error } = await db.rpc('transition_work_entry', {
    p_work_entry_id: input.workEntryId,
    p_actor_id: input.actorId,
    p_action: input.action,
    p_reason: input.reason,
  });

  if (error) {
    throw fromSupabaseError(error);
  }
}

/** The raw work_entries row an admin edit starts from. */
export async function getEditableWorkRow(
  db: SupabaseClient,
  id: string,
): Promise<DbRecord | null> {
  const { data, error } = await db
    .from('work_entries')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  return data ? asRecord(data) : null;
}

/**
 * Saves an admin edit. The status guard means an entry that was approved or
 * rejected a moment ago is not changed by a late edit.
 */
export async function updatePendingWorkRow(
  db: SupabaseClient,
  id: string,
  fields: Record<string, unknown>,
): Promise<void> {
  const { data, error } = await db
    .from('work_entries')
    .update(fields)
    .eq('id', id)
    .eq('status', 'PENDING_VERIFICATION')
    .select('id');

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!Array.isArray(data) || data.length === 0) {
    throw AppError.conflict(
      'Only pending work entries can be edited.',
      'INVALID_STATE',
    );
  }
}
