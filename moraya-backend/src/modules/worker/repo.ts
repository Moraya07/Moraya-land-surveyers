
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ExpenseCategory, VerificationStatus } from '../../types/env';
import { AppError, fromSupabaseError } from '../../lib/errors';
import { categoriesFromRow, resolveCategoryFilter } from '../../lib/categories';
import type {
  WorkerWorkListQuery,
  WorkerExpenseListQuery,
  WorkerSiteListQuery,
  WorkerSalaryListQuery,
} from './schemas';

type RecordValue = Record<string, unknown>;

export interface WorkerWorkItem {
  id: string;
  entryNo: string;
  workDate: string;
  workTime: string;
  status: VerificationStatus;
  site: { id: string; name: string; clientName: string };
  surveyor: { id: string; name: string; employeeCode: string };
  assistant: { id: string; name: string; employeeCode: string } | null;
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
}

export interface WorkerWorkDetail extends WorkerWorkItem {
  verifiedBy: { id: string; name: string } | null;
  versions: {
    version: number;
    action: string;
    actorName: string | null;
    reason: string | null;
    snapshot: object;
    createdAt: string;
  }[];
}

export interface WorkerExpenseItem {
  id: string;
  expenseNo: string;
  workEntryId: string;
  workEntryNo: string;
  expenseDate: string;
  amountPaise: number;
  category: ExpenseCategory;
  categories: ExpenseCategory[];
  remarks: string | null;
  status: VerificationStatus;
  voidReason: string | null;
  employee: { id: string; name: string; employeeCode: string };
  site: { id: string; name: string };
  verifiedAt: string | null;
  createdAt: string;
}

export interface WorkerSiteItem {
  id: string;
  name: string;
  location: string | null;
  clientName: string | null;
  status: string;
  lastWorkDate: string | null;
  myVerifiedWorkCount: number;
}

const WORK_SELECT =
  '*,site:sites!site_id(id,name,client_name),surveyor:employees!surveyor_id(id,name,employee_code),assistant:employees!assistant_id(id,name,employee_code),expense:expenses(id,expense_no,amount_paise,category,categories,status)';

function record(value: unknown): RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as RecordValue : {};
}

function relation(value: unknown): RecordValue | null {
  if (Array.isArray(value)) return value.length ? record(value[0]) : null;
  return typeof value === 'object' && value !== null ? record(value) : null;
}

function str(r: RecordValue, key: string): string {
  if (typeof r[key] !== 'string') throw AppError.internal();
  return r[key] as string;
}

function nullableStr(r: RecordValue, key: string): string | null {
  return typeof r[key] === 'string' ? r[key] as string : null;
}

function num(r: RecordValue, key: string): number {
  if (typeof r[key] !== 'number') throw AppError.internal();
  return r[key] as number;
}

function mapWork(value: unknown): WorkerWorkItem {
  const r = record(value);
  const site = relation(r.site);
  const surveyor = relation(r.surveyor);
  const assistant = relation(r.assistant);
  const expense = relation(r.expense);
  if (!site || !surveyor) throw AppError.internal();

  return {
    id: str(r, 'id'),
    entryNo: str(r, 'entry_no'),
    workDate: str(r, 'work_date'),
    workTime: str(r, 'work_time').slice(0, 5),
    status: str(r, 'status') as VerificationStatus,
    site: { id: str(site, 'id'), name: str(site, 'name'), clientName: nullableStr(site, 'client_name') ?? '' },
    surveyor: { id: str(surveyor, 'id'), name: str(surveyor, 'name'), employeeCode: str(surveyor, 'employee_code') },
    assistant: assistant ? { id: str(assistant, 'id'), name: str(assistant, 'name'), employeeCode: str(assistant, 'employee_code') } : null,
    expense: expense ? {
      id: str(expense, 'id'),
      expenseNo: str(expense, 'expense_no'),
      amountPaise: num(expense, 'amount_paise'),
      category: categoriesFromRow(expense)[0] ?? 'OTHER',
      categories: categoriesFromRow(expense),
      status: str(expense, 'status') as VerificationStatus,
    } : null,
    remarks: nullableStr(r, 'remarks'),
    version: num(r, 'version'),
    reviewReason: nullableStr(r, 'review_reason'),
    submittedAt: nullableStr(r, 'submitted_at'),
    verifiedAt: nullableStr(r, 'verified_at'),
    createdAt: str(r, 'created_at'),
  };
}

function escapeIlike(s: string): string {
  return s.replace(/[\\%_]/g, '\\$&');
}

export async function listWorkerWork(
  db: SupabaseClient,
  employeeId: string,
  filters: WorkerWorkListQuery,
): Promise<{ rows: (WorkerWorkItem & { myRole: 'SURVEYOR' | 'ASSISTANT' })[]; total: number }> {
  const from = (filters.page - 1) * filters.pageSize;
  const to = from + filters.pageSize - 1;

  const [surveyorQuery, assistantQuery] = await Promise.all([
    buildWorkQuery(db, employeeId, 'surveyor_id', filters, from, to),
    buildWorkQuery(db, employeeId, 'assistant_id', filters, from, to),
  ]);

  const surveyorRows = surveyorQuery.rows.map((row) => ({ ...row, myRole: 'SURVEYOR' as const }));
  const assistantRows = assistantQuery.rows.map((row) => ({
    ...row,
    expense: null,
    myRole: 'ASSISTANT' as const,
  }));

  const combined = [...surveyorRows, ...assistantRows].sort((a, b) => {
    const dateTimeA = `${a.workDate} ${a.workTime}`;
    const dateTimeB = `${b.workDate} ${b.workTime}`;
    return dateTimeB.localeCompare(dateTimeA);
  });

  const total = surveyorQuery.total + assistantQuery.total;
  const start = from;
  return { rows: combined.slice(start, start + filters.pageSize), total };
}

async function buildWorkQuery(
  db: SupabaseClient,
  employeeId: string,
  column: 'surveyor_id' | 'assistant_id',
  filters: WorkerWorkListQuery,
  from: number,
  to: number,
): Promise<{ rows: WorkerWorkItem[]; total: number }> {
  let q = db.from('work_entries').select(WORK_SELECT, { count: 'exact' }).eq(column, employeeId);
  if (filters.status) q = q.eq('status', filters.status);
  if (filters.siteId) q = q.eq('site_id', filters.siteId);
  if (filters.from) q = q.gte('work_date', filters.from);
  if (filters.to) q = q.lte('work_date', filters.to);
  if (filters.q) q = q.ilike('entry_no', `%${escapeIlike(filters.q)}%`);
  const { data, error, count } = await q.order('work_date', { ascending: false }).order('work_time', { ascending: false }).range(from, to);
  if (error) throw fromSupabaseError(error);
  return { rows: (data ?? []).map(mapWork), total: count ?? 0 };
}

export async function getWorkerWorkRow(db: SupabaseClient, id: string, employeeId: string): Promise<RecordValue | null> {
  const { data, error } = await db.from('work_entries').select(WORK_SELECT)
    .eq('id', id).or(`surveyor_id.eq.${employeeId},assistant_id.eq.${employeeId}`).maybeSingle();
  if (error) throw fromSupabaseError(error);
  return data ? record(data) : null;
}

export async function getWorkerWorkDetail(db: SupabaseClient, row: RecordValue): Promise<WorkerWorkDetail> {
  const base = mapWork(row);
  const { data, error } = await db.from('work_entry_versions').select('version,action,actor_id,reason,snapshot,created_at')
    .eq('work_entry_id', base.id).order('version', { ascending: true });
  if (error) throw fromSupabaseError(error);
  const versionRows = data ?? [];
  const ids = [...new Set(versionRows.map((v) => v.actor_id).filter((v): v is string => typeof v === 'string'))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: employees, error: employeeError } = await db.from('employees').select('id,name').in('id', ids);
    if (employeeError) throw fromSupabaseError(employeeError);
    for (const e of employees ?? []) names.set(e.id, e.name);
  }
  const verifiedById = typeof row.verified_by === 'string' ? row.verified_by : null;
  if (verifiedById && !names.has(verifiedById)) {
    const { data: verified, error: verifiedError } = await db.from('employees').select('id,name').eq('id', verifiedById).maybeSingle();
    if (verifiedError) throw fromSupabaseError(verifiedError);
    if (verified) names.set(verified.id, verified.name);
  }
  return {
    ...base,
    verifiedBy: verifiedById && names.has(verifiedById) ? { id: verifiedById, name: names.get(verifiedById)! } : null,
    versions: versionRows.map((v) => ({
      version: v.version,
      action: v.action,
      actorName: typeof v.actor_id === 'string' ? names.get(v.actor_id) ?? null : null,
      reason: v.reason ?? null,
      snapshot: typeof v.snapshot === 'object' && v.snapshot !== null ? v.snapshot : {},
      createdAt: v.created_at,
    })),
  };
}

export async function getActiveSite(db: SupabaseClient, id: string): Promise<RecordValue | null> {
  const { data, error } = await db.from('sites').select('id,name,status').eq('id', id).maybeSingle();
  if (error) throw fromSupabaseError(error);
  return data ? record(data) : null;
}

export async function getEmployee(db: SupabaseClient, id: string): Promise<RecordValue | null> {
  const { data, error } = await db.from('employees').select('id,name,employee_code,status,role,can_be_assistant').eq('id', id).maybeSingle();
  if (error) throw fromSupabaseError(error);
  return data ? record(data) : null;
}

export async function findDuplicateWork(
  db: SupabaseClient,
  employeeId: string,
  siteId: string,
  date: string,
  time: string,
  excludeId?: string,
): Promise<boolean> {
  let q = db.from('work_entries').select('id').eq('surveyor_id', employeeId).eq('site_id', siteId)
    .eq('work_date', date).eq('work_time', time).not('status', 'in', '(CANCELLED,REJECTED)');
  if (excludeId) q = q.neq('id', excludeId);
  const { data, error } = await q.limit(1);
  if (error) throw fromSupabaseError(error);
  return (data ?? []).length > 0;
}

export async function nextDocNo(db: SupabaseClient, prefix: string, year: number): Promise<string> {
  const { data, error } = await db.rpc('next_doc_no', { p_prefix: prefix, p_year: year });
  if (error) throw fromSupabaseError(error);
  if (typeof data !== 'string' || !data) throw AppError.internal();
  return data;
}

export async function insertWork(
  db: SupabaseClient,
  input: Record<string, unknown>,
): Promise<RecordValue> {
  const { data, error } = await db.from('work_entries').insert(input).select('id').single();
  if (error) throw fromSupabaseError(error);
  return record(data);
}

export async function insertExpense(
  db: SupabaseClient,
  input: Record<string, unknown>,
): Promise<void> {
  const { error } = await db.from('expenses').insert(input);
  if (error) throw fromSupabaseError(error);
}

export async function deleteWork(db: SupabaseClient, id: string): Promise<void> {
  const { error } = await db.from('work_entries').delete().eq('id', id);
  if (error) throw fromSupabaseError(error);
}

export async function updateWork(db: SupabaseClient, id: string, input: Record<string, unknown>): Promise<void> {
  const { error } = await db.from('work_entries').update(input).eq('id', id);
  if (error) throw fromSupabaseError(error);
}

export async function getExpenseByWork(db: SupabaseClient, workEntryId: string): Promise<RecordValue | null> {
  const { data, error } = await db.from('expenses').select('*').eq('work_entry_id', workEntryId).maybeSingle();
  if (error) throw fromSupabaseError(error);
  return data ? record(data) : null;
}

// NOTE: never use upsert for expenses. `expenses.expense_no` is NOT NULL and
// Postgres checks NOT NULL on the proposed INSERT row before ON CONFLICT runs,
// so an upsert without expense_no fails even when the row already exists.
export async function updateWorkerExpense(db: SupabaseClient, id: string, input: RecordValue): Promise<void> {
  const { error } = await db.from('expenses').update(input).eq('id', id);
  if (error) throw fromSupabaseError(error);
}

export async function removeWorkerExpense(db: SupabaseClient, id: string): Promise<void> {
  const { error } = await db.from('expenses').update({ status: 'CANCELLED', void_reason: 'Removed by worker' }).eq('id', id);
  if (error) throw fromSupabaseError(error);
}

export async function listWorkerExpenses(
  db: SupabaseClient,
  employeeId: string,
  filters: WorkerExpenseListQuery,
): Promise<{ rows: WorkerExpenseItem[]; total: number; totals: { totalPaise: number; verifiedPaise: number; pendingPaise: number; rejectedPaise: number } }> {
  const from = (filters.page - 1) * filters.pageSize;
  const to = from + filters.pageSize - 1;
  let q = db.from('expenses').select('*,work_entry:work_entries!work_entry_id(id,entry_no),employee:employees!employee_id(id,name,employee_code),site:sites!site_id(id,name)', { count: 'exact' })
    .eq('employee_id', employeeId);
  if (filters.status) q = q.eq('status', filters.status);
  if (filters.siteId) q = q.eq('site_id', filters.siteId);
  const categoryFilter = resolveCategoryFilter(filters);
  if (categoryFilter) q = q.overlaps('categories', categoryFilter);
  if (filters.from) q = q.gte('expense_date', filters.from);
  if (filters.to) q = q.lte('expense_date', filters.to);
  const { data, error, count } = await q.order('expense_date', { ascending: false }).range(from, to);
  if (error) throw fromSupabaseError(error);

  const rows = (data ?? []).map((value) => {
    const r = record(value);
    const work = relation(r.work_entry);
    const employee = relation(r.employee);
    const site = relation(r.site);
    if (!work || !employee || !site) throw AppError.internal();
    return {
      id: str(r, 'id'), expenseNo: str(r, 'expense_no'), workEntryId: str(r, 'work_entry_id'),
      workEntryNo: str(work, 'entry_no'), expenseDate: str(r, 'expense_date'), amountPaise: num(r, 'amount_paise'),
      category: categoriesFromRow(r)[0] ?? 'OTHER', categories: categoriesFromRow(r), remarks: nullableStr(r, 'remarks'), status: str(r, 'status') as VerificationStatus,
      voidReason: nullableStr(r, 'void_reason'),
      employee: { id: str(employee, 'id'), name: str(employee, 'name'), employeeCode: str(employee, 'employee_code') },
      site: { id: str(site, 'id'), name: str(site, 'name') }, verifiedAt: nullableStr(r, 'verified_at'), createdAt: str(r, 'created_at'),
    } satisfies WorkerExpenseItem;
  });

  // Totals are computed across the filtered result set; limited by the A10b query budget.
  let totalQuery = db.from('expenses').select('amount_paise,status').eq('employee_id', employeeId);
  if (filters.siteId) totalQuery = totalQuery.eq('site_id', filters.siteId);
  if (categoryFilter) totalQuery = totalQuery.overlaps('categories', categoryFilter);
  if (filters.from) totalQuery = totalQuery.gte('expense_date', filters.from);
  if (filters.to) totalQuery = totalQuery.lte('expense_date', filters.to);
  if (filters.status) totalQuery = totalQuery.eq('status', filters.status);
  const { data: totalsRows, error: totalsError } = await totalQuery.range(0, 4999);
  if (totalsError) throw fromSupabaseError(totalsError);
  const totals = { totalPaise: 0, verifiedPaise: 0, pendingPaise: 0, rejectedPaise: 0 };
  for (const r of totalsRows ?? []) {
    const amount = typeof r.amount_paise === 'number' ? r.amount_paise : 0;
    totals.totalPaise += amount;
    if (r.status === 'VERIFIED') totals.verifiedPaise += amount;
    else if (r.status === 'PENDING_VERIFICATION') totals.pendingPaise += amount;
    else if (r.status === 'REJECTED') totals.rejectedPaise += amount;
  }
  return { rows, total: count ?? 0, totals };
}

export async function getWorkerExpense(
  db: SupabaseClient,
  id: string,
  employeeId: string,
): Promise<WorkerExpenseItem | null> {
  const { data, error } = await db.from('expenses').select('*,work_entry:work_entries!work_entry_id(id,entry_no),employee:employees!employee_id(id,name,employee_code),site:sites!site_id(id,name)')
    .eq('id', id).eq('employee_id', employeeId).maybeSingle();
  if (error) throw fromSupabaseError(error);
  if (!data) return null;
  const r = record(data); const work = relation(r.work_entry); const employee = relation(r.employee); const site = relation(r.site);
  if (!work || !employee || !site) throw AppError.internal();
  return {
    id: str(r, 'id'), expenseNo: str(r, 'expense_no'), workEntryId: str(r, 'work_entry_id'), workEntryNo: str(work, 'entry_no'),
    expenseDate: str(r, 'expense_date'), amountPaise: num(r, 'amount_paise'), category: categoriesFromRow(r)[0] ?? 'OTHER', categories: categoriesFromRow(r),
    remarks: nullableStr(r, 'remarks'), status: str(r, 'status') as VerificationStatus, voidReason: nullableStr(r, 'void_reason'),
    employee: { id: str(employee, 'id'), name: str(employee, 'name'), employeeCode: str(employee, 'employee_code') },
    site: { id: str(site, 'id'), name: str(site, 'name') }, verifiedAt: nullableStr(r, 'verified_at'), createdAt: str(r, 'created_at'),
  };
}

export async function listWorkerSites(
  db: SupabaseClient,
  employeeId: string,
  filters: WorkerSiteListQuery,
): Promise<{ rows: WorkerSiteItem[]; total: number }> {
  const { data: entries, error: entriesError } = await db.from('work_entries').select('site_id,work_date,status').or(`surveyor_id.eq.${employeeId},assistant_id.eq.${employeeId}`);
  if (entriesError) throw fromSupabaseError(entriesError);
  const entryRows = entries ?? [];
  const siteIds = [...new Set(entryRows.map((e) => e.site_id).filter((id): id is string => typeof id === 'string'))];
  let q = db.from('sites').select('id,name,location,client_name,status', { count: 'exact' });
  if (siteIds.length) q = q.or(`status.eq.ACTIVE,id.in.(${siteIds.join(',')})`);
  else q = q.eq('status', 'ACTIVE');
  if (filters.q) q = q.ilike('name', `%${escapeIlike(filters.q)}%`);
  if (filters.status) q = q.eq('status', filters.status);
  const from = (filters.page - 1) * filters.pageSize;
  const { data, error, count } = await q.order('name').range(from, from + filters.pageSize - 1);
  if (error) throw fromSupabaseError(error);

  const rows = (data ?? []).map((s) => {
    const related = entryRows.filter((e) => e.site_id === s.id);
    const verified = related.filter((e) => e.status === 'VERIFIED');
    const dates = related.map((e) => e.work_date).filter((d): d is string => typeof d === 'string').sort().reverse();
    return {
      id: s.id, name: s.name, location: s.location ?? null, clientName: s.client_name ?? null, status: s.status,
      lastWorkDate: dates[0] ?? null, myVerifiedWorkCount: verified.length,
    };
  });
  return { rows, total: count ?? 0 };
}

export async function getWorkerSite(
  db: SupabaseClient,
  siteId: string,
  employeeId: string,
): Promise<WorkerSiteItem & { recentWork: WorkerWorkItem[] } | null> {
  const { data: site, error } = await db.from('sites').select('id,name,location,client_name,status').eq('id', siteId).maybeSingle();
  if (error) throw fromSupabaseError(error);
  if (!site) return null;
  const { data: work, error: workError } = await db.from('work_entries').select(WORK_SELECT)
    .eq('site_id', siteId).or(`surveyor_id.eq.${employeeId},assistant_id.eq.${employeeId}`)
    .order('work_date', { ascending: false }).order('work_time', { ascending: false }).limit(10);
  if (workError) throw fromSupabaseError(workError);
  const entries = (work ?? []).map(mapWork);
  return {
    id: site.id, name: site.name, location: site.location ?? null, clientName: site.client_name ?? null, status: site.status,
    lastWorkDate: entries[0]?.workDate ?? null, myVerifiedWorkCount: entries.filter((e) => e.status === 'VERIFIED').length,
    recentWork: entries,
  };
}

export async function listWorkerSalary(
  db: SupabaseClient,
  employeeId: string,
  filters: WorkerSalaryListQuery,
): Promise<{ rows: RecordValue[]; total: number }> {
  const from = (filters.page - 1) * filters.pageSize;
  const { data, error, count } = await db.from('salary_records')
    .select('*,employee:employees!employee_id(id,name,employee_code,designation)', { count: 'exact' })
    .eq('employee_id', employeeId).neq('status', 'CANCELLED')
    .order('period_month', { ascending: false }).range(from, from + filters.pageSize - 1);
  if (error) throw fromSupabaseError(error);
  return { rows: (data ?? []).map(record), total: count ?? 0 };
}

export async function getWorkerSalary(
  db: SupabaseClient,
  id: string,
  employeeId: string,
): Promise<RecordValue | null> {
  const { data, error } = await db.from('salary_records')
    .select('*,employee:employees!employee_id(id,name,employee_code,designation)')
    .eq('id', id).eq('employee_id', employeeId).neq('status', 'CANCELLED').maybeSingle();
  if (error) throw fromSupabaseError(error);
  return data ? record(data) : null;
}
