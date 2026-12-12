
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SiteStatus } from '../../types/env';
import type {
  SiteListQuery,
  CreateSiteInput,
  UpdateSiteInput,
  SiteRelatedListQuery,
} from './schemas';

export interface SiteRow {
  id: string;
  sr_no: number;
  site_date: string;
  location: string;
  name: string;
  client_name: string;
  status: SiteStatus;
  default_rate_paise: number | null;
  status_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface RelatedRows {
  rows: unknown[];
  total: number;
}

const SITE_SORT_COLUMNS: Record<string, string> = {
  name: 'name',
  siteDate: 'site_date',
  clientName: 'client_name',
  createdAt: 'created_at',
  srNo: 'sr_no',
};

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export async function findDuplicateSite(
  db: SupabaseClient,
  input: Pick<CreateSiteInput, 'name' | 'clientName' | 'location'>,
): Promise<SiteRow | null> {
  const { data, error } = await db
    .from('sites')
    .select('*')
    .ilike('name', escapeLike(input.name))
    .ilike('client_name', escapeLike(input.clientName))
    .ilike('location', escapeLike(input.location))
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data as SiteRow | null;
}

export async function findDuplicateSiteForUpdate(
  db: SupabaseClient,
  siteId: string,
  input: Pick<UpdateSiteInput, 'name' | 'clientName' | 'location'>,
): Promise<SiteRow | null> {
  if (
    input.name === undefined &&
    input.clientName === undefined &&
    input.location === undefined
  ) {
    return null;
  }

  const { data: current, error: currentError } = await db
    .from('sites')
    .select('name, client_name, location')
    .eq('id', siteId)
    .maybeSingle();

  if (currentError) throw currentError;
  if (!current) return null;

  const row = current as {
    name: string;
    client_name: string;
    location: string;
  };

  const { data, error } = await db
    .from('sites')
    .select('*')
    .ilike('name', escapeLike(input.name ?? row.name))
    .ilike('client_name', escapeLike(input.clientName ?? row.client_name))
    .ilike('location', escapeLike(input.location ?? row.location))
    .neq('id', siteId)
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data as SiteRow | null;
}

export async function insertSite(
  db: SupabaseClient,
  input: CreateSiteInput,
  createdBy: string,
): Promise<SiteRow> {
  const { data, error } = await db
    .from('sites')
    .insert({
      site_date: input.siteDate,
      location: input.location,
      name: input.name,
      client_name: input.clientName,
      status: input.status,
      default_rate_paise: input.defaultRatePaise ?? null,
      created_by: createdBy,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data as SiteRow;
}

export async function listSites(
  db: SupabaseClient,
  query: SiteListQuery,
): Promise<{ rows: SiteRow[]; total: number }> {
  const [field, direction] = query.sort.split(':');
  const column = SITE_SORT_COLUMNS[field ?? 'srNo'] ?? 'sr_no';

  let request = db
    .from('sites')
    .select('*', { count: 'exact' });

  if (query.status) request = request.eq('status', query.status);
  if (query.client) request = request.eq('client_name', query.client);

  if (query.q) {
    const term = `%${escapeLike(query.q)}%`;
    request = request.or(
      `name.ilike.${term},location.ilike.${term},client_name.ilike.${term}`,
    );
  }

  const from = (query.page - 1) * query.pageSize;
  const to = from + query.pageSize - 1;

  const { data, error, count } = await request
    .order(column, { ascending: direction === 'asc' })
    .range(from, to);

  if (error) throw error;

  return {
    rows: (data ?? []) as SiteRow[],
    total: count ?? 0,
  };
}

export async function getSiteById(
  db: SupabaseClient,
  siteId: string,
): Promise<SiteRow | null> {
  const { data, error } = await db
    .from('sites')
    .select('*')
    .eq('id', siteId)
    .maybeSingle();

  if (error) throw error;
  return data as SiteRow | null;
}

export async function updateSite(
  db: SupabaseClient,
  siteId: string,
  input: UpdateSiteInput,
): Promise<SiteRow> {
  const payload: Record<string, unknown> = {};

  if (input.siteDate !== undefined) payload.site_date = input.siteDate;
  if (input.location !== undefined) payload.location = input.location;
  if (input.name !== undefined) payload.name = input.name;
  if (input.clientName !== undefined) payload.client_name = input.clientName;
  if (input.defaultRatePaise !== undefined) {
    payload.default_rate_paise = input.defaultRatePaise;
  }

  const { data, error } = await db
    .from('sites')
    .update(payload)
    .eq('id', siteId)
    .select('*')
    .single();

  if (error) throw error;
  return data as SiteRow;
}

export async function updateSiteStatus(
  db: SupabaseClient,
  siteId: string,
  status: SiteStatus,
  reason: string | null,
): Promise<SiteRow> {
  const { data, error } = await db
    .from('sites')
    .update({ status, status_reason: reason })
    .eq('id', siteId)
    .select('*')
    .single();

  if (error) throw error;
  return data as SiteRow;
}

/**
 * Client names for a dropdown. A client is the `client_name` of a site.
 * With `siteId` only that site's client is returned (an unknown site, or a
 * site with no client name, gives an empty list - never an error).
 * Without `siteId` the old behaviour stays: every distinct client name.
 */
export async function listClientNames(
  db: SupabaseClient,
  siteId?: string,
): Promise<string[]> {
  let request = db
    .from('sites')
    .select('client_name')
    .order('client_name', { ascending: true });

  if (siteId) {
    request = request.eq('id', siteId);
  }

  const { data, error } = await request.range(0, 4999);

  if (error) throw error;

  const names = new Set<string>();

  for (const row of data ?? []) {
    const value = (row as { client_name: string | null }).client_name;
    if (typeof value === 'string' && value.trim()) names.add(value.trim());
  }

  return [...names].sort((a, b) => a.localeCompare(b, 'en'));
}

export async function getWorkRows(
  db: SupabaseClient,
  siteId: string,
  query: SiteRelatedListQuery,
): Promise<RelatedRows> {
  let request = db
    .from('work_entries')
    .select(
      '*, site:sites!site_id(id,name,client_name), surveyor:employees!surveyor_id(id,name,employee_code), assistant:employees!assistant_id(id,name,employee_code), expense:expenses(id,expense_no,amount_paise,category,categories,status)',
      { count: 'exact' },
    )
    .eq('site_id', siteId);

  if (query.status) request = request.eq('status', query.status);
  if (query.from) request = request.gte('work_date', query.from);
  if (query.to) request = request.lte('work_date', query.to);

  const from = (query.page - 1) * query.pageSize;
  const to = from + query.pageSize - 1;

  const { data, error, count } = await request
    .order('work_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

export async function getExpenseRows(
  db: SupabaseClient,
  siteId: string,
  query: SiteRelatedListQuery,
): Promise<RelatedRows> {
  let request = db
    .from('expenses')
    .select(
      '*, employee:employees!employee_id(id,name,employee_code), site:sites!site_id(id,name), work_entry:work_entries!work_entry_id(entry_no)',
      { count: 'exact' },
    )
    .eq('site_id', siteId);

  if (query.status) request = request.eq('status', query.status);
  if (query.from) request = request.gte('expense_date', query.from);
  if (query.to) request = request.lte('expense_date', query.to);

  const from = (query.page - 1) * query.pageSize;
  const to = from + query.pageSize - 1;

  const { data, error, count } = await request
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

export async function getIncomeRows(
  db: SupabaseClient,
  siteId: string,
  query: SiteRelatedListQuery,
): Promise<RelatedRows> {
  let request = db
    .from('site_income')
    .select(
      '*, site:sites!site_id(id,name,client_name), invoice:invoices!invoice_id(invoice_no)',
      { count: 'exact' },
    )
    .eq('site_id', siteId);

  if (query.status) request = request.eq('status', query.status);
  if (query.from) request = request.gte('income_date', query.from);
  if (query.to) request = request.lte('income_date', query.to);

  const from = (query.page - 1) * query.pageSize;
  const to = from + query.pageSize - 1;

  const { data, error, count } = await request
    .order('income_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

export async function getSiteSummaryRows(
  db: SupabaseClient,
  siteId: string,
): Promise<{
  income: unknown[];
  expenses: unknown[];
  work: unknown[];
  pendingIncome: unknown[];
  pendingExpenses: unknown[];
  pendingWork: unknown[];
  invoicesCount: number;
}> {
  const results = await Promise.all([
    db.from('site_income')
      .select('received_paise,status')
      .eq('site_id', siteId)
      .neq('status', 'CANCELLED')
      .range(0, 4999),
    db.from('expenses')
      .select('amount_paise,status')
      .eq('site_id', siteId)
      .eq('status', 'VERIFIED')
      .range(0, 4999),
    db.from('work_entries')
      .select('work_date,status')
      .eq('site_id', siteId)
      .eq('status', 'VERIFIED')
      .order('work_date', { ascending: false })
      .range(0, 4999),
    db.from('site_income')
      .select('amount_paise,received_paise,status')
      .eq('site_id', siteId)
      .in('status', ['PENDING', 'PARTIALLY_RECEIVED'])
      .range(0, 4999),
    db.from('expenses')
      .select('amount_paise,status')
      .eq('site_id', siteId)
      .in('status', ['PENDING_VERIFICATION', 'CHANGES_REQUESTED'])
      .range(0, 4999),
    db.from('work_entries')
      .select('id,status')
      .eq('site_id', siteId)
      .in('status', ['PENDING_VERIFICATION', 'CHANGES_REQUESTED'])
      .range(0, 4999),
    db.from('invoices')
      .select('id', { count: 'exact', head: true })
      .eq('site_id', siteId),
  ]);

  for (const result of results) {
    if (result.error) throw result.error;
  }

  return {
    income: results[0].data ?? [],
    expenses: results[1].data ?? [],
    work: results[2].data ?? [],
    pendingIncome: results[3].data ?? [],
    pendingExpenses: results[4].data ?? [],
    pendingWork: results[5].data ?? [],
    invoicesCount: results[6].count ?? 0,
  };
}

export async function getSiteAuditRows(
  db: SupabaseClient,
  siteId: string,
  page: number,
  pageSize: number,
): Promise<RelatedRows> {
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data, error, count } = await db
    .from('audit_logs')
    .select('*', { count: 'exact' })
    .eq('entity_type', 'SITE')
    .eq('entity_id', siteId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

export async function getEmployeeNames(
  db: SupabaseClient,
  ids: string[],
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();

  const { data, error } = await db
    .from('employees')
    .select('id,name')
    .in('id', ids);

  if (error) throw error;

  const result = new Map<string, string>();

  for (const row of data ?? []) {
    const employee = row as { id: string; name: string };
    result.set(employee.id, employee.name);
  }

  return result;
}
