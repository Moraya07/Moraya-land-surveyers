
import type { SupabaseClient } from '@supabase/supabase-js';
import type { IncomeStatus } from '../../types/env';
import { AppError, fromSupabaseError } from '../../lib/errors';
import type { IncomeListQuery } from './schemas';

export interface IncomeListItem {
  id: string;
  incomeNo: string;
  siteId: string;
  siteName: string;
  clientName: string;
  incomeDate: string;
  amountPaise: number;
  receivedPaise: number;
  reference: string | null;
  remarks: string | null;
  status: IncomeStatus;
  invoiceId: string | null;
  invoiceNo: string | null;
  /** Set when this income is the visit rate of a submitted work entry. */
  workEntryId: string | null;
  cancelReason: string | null;
  createdAt: string;
}

export type IncomeRecord = IncomeListItem;

export interface IncomeTotals {
  receivedPaise: number;
  pendingPaise: number;
}

export interface IncomeListResult {
  rows: IncomeListItem[];
  total: number;
  totals: IncomeTotals;
  totalsApproximate: boolean;
}

interface DbSite {
  id: string;
  name: string;
  client_name: string | null;
}

interface DbInvoice {
  invoice_no: string | null;
}

interface DbIncomeRow {
  id: string;
  income_no: string;
  site_id: string;
  income_date: string;
  amount_paise: number;
  received_paise: number;
  reference: string | null;
  remarks: string | null;
  status: IncomeStatus;
  invoice_id: string | null;
  work_entry_id?: string | null;
  cancel_reason: string | null;
  created_at: string;
  site: DbSite | null;
  invoice: DbInvoice | null;
}

interface DbIncomeTotalRow {
  amount_paise: number;
  received_paise: number;
  status: IncomeStatus;
}

export interface IncomeSite {
  id: string;
  name: string;
  clientName: string;
}

const INCOME_SELECT =
  '*, site:sites!site_id!inner(id,name,client_name), invoice:invoices!invoice_id(invoice_no)';

const SORT_COLUMNS: Record<
  IncomeListQuery['sort'],
  { column: string; ascending: boolean }
> = {
  'incomeDate:asc': { column: 'income_date', ascending: true },
  'incomeDate:desc': { column: 'income_date', ascending: false },
  'amountPaise:asc': { column: 'amount_paise', ascending: true },
  'amountPaise:desc': { column: 'amount_paise', ascending: false },
  'createdAt:asc': { column: 'created_at', ascending: true },
  'createdAt:desc': { column: 'created_at', ascending: false },
  'status:asc': { column: 'status', ascending: true },
  'status:desc': { column: 'status', ascending: false },
};

function escapeLike(value: string): string {
  return value.replace(/[%_]/g, '\\$&');
}

function mapIncomeRow(row: DbIncomeRow): IncomeRecord {
  if (!row.site) {
    throw AppError.internal();
  }

  return {
    id: row.id,
    incomeNo: row.income_no,
    siteId: row.site_id,
    siteName: row.site.name,
    clientName: row.site.client_name ?? '',
    incomeDate: row.income_date,
    amountPaise: Number(row.amount_paise),
    receivedPaise: Number(row.received_paise),
    reference: row.reference,
    remarks: row.remarks,
    status: row.status,
    invoiceId: row.invoice_id,
    invoiceNo: row.invoice?.invoice_no ?? null,
    workEntryId: row.work_entry_id ?? null,
    cancelReason: row.cancel_reason,
    createdAt: row.created_at,
  };
}

export function toIncomeListItem(
  income: IncomeRecord,
): IncomeListItem {
  return {
    id: income.id,
    incomeNo: income.incomeNo,
    siteId: income.siteId,
    siteName: income.siteName,
    clientName: income.clientName,
    incomeDate: income.incomeDate,
    amountPaise: income.amountPaise,
    receivedPaise: income.receivedPaise,
    reference: income.reference,
    remarks: income.remarks,
    status: income.status,
    invoiceId: income.invoiceId,
    invoiceNo: income.invoiceNo,
    workEntryId: income.workEntryId,
    cancelReason: income.cancelReason,
    createdAt: income.createdAt,
  };
}

function mapRows(rows: unknown[]): IncomeListItem[] {
  return rows.map((row) =>
    toIncomeListItem(mapIncomeRow(row as DbIncomeRow)),
  );
}

export async function listIncomeRows(
  db: SupabaseClient,
  query: IncomeListQuery,
): Promise<IncomeListResult> {
  const sort = SORT_COLUMNS[query.sort];
  const from = (query.page - 1) * query.pageSize;
  const to = from + query.pageSize - 1;

  let listQuery = db
    .from('site_income')
    .select(INCOME_SELECT, { count: 'exact' });

  let totalsQuery = db
    .from('site_income')
    .select(
      'amount_paise,received_paise,status,site:sites!site_id!inner(client_name)',
      { count: 'exact' },
    );

  if (query.siteId) {
    listQuery = listQuery.eq('site_id', query.siteId);
    totalsQuery = totalsQuery.eq('site_id', query.siteId);
  }

  if (query.status) {
    listQuery = listQuery.eq('status', query.status);
    totalsQuery = totalsQuery.eq('status', query.status);
  }

  if (query.clientName) {
    const clientName = `%${escapeLike(query.clientName)}%`;
    listQuery = listQuery.ilike('site.client_name', clientName);
    totalsQuery = totalsQuery.ilike('site.client_name', clientName);
  }

  if (query.from) {
    listQuery = listQuery.gte('income_date', query.from);
    totalsQuery = totalsQuery.gte('income_date', query.from);
  }

  if (query.to) {
    listQuery = listQuery.lte('income_date', query.to);
    totalsQuery = totalsQuery.lte('income_date', query.to);
  }

  if (query.q) {
    const search = `%${escapeLike(query.q)}%`;
    const searchFilter =
      `income_no.ilike.${search},reference.ilike.${search}`;

    listQuery = listQuery.or(searchFilter);
    totalsQuery = totalsQuery.or(searchFilter);
  }

  listQuery = listQuery
    .order(sort.column, { ascending: sort.ascending })
    .order('created_at', { ascending: false })
    // Records can share these values; this keeps the pages stable.
    .order('id')
    .range(from, to);

  totalsQuery = totalsQuery.range(0, 4999);

  const [listResult, totalsResult] = await Promise.all([
    listQuery,
    totalsQuery,
  ]);

  if (listResult.error) {
    throw fromSupabaseError(listResult.error);
  }

  if (totalsResult.error) {
    throw fromSupabaseError(totalsResult.error);
  }

  const totalRows = (totalsResult.data ?? []) as unknown as DbIncomeTotalRow[];

  let receivedPaise = 0;
  let pendingPaise = 0;

  for (const row of totalRows) {
    const amountPaise = Number(row.amount_paise);
    const rowReceivedPaise = Number(row.received_paise);

    if (row.status !== 'CANCELLED') {
      receivedPaise += rowReceivedPaise;
    }

    if (
      row.status === 'PENDING' ||
      row.status === 'PARTIALLY_RECEIVED'
    ) {
      pendingPaise += amountPaise - rowReceivedPaise;
    }
  }

  return {
    rows: mapRows((listResult.data ?? []) as unknown[]),
    total: listResult.count ?? 0,
    totals: {
      receivedPaise,
      pendingPaise,
    },
    totalsApproximate: (totalsResult.count ?? 0) > 5000,
  };
}

export async function getIncomeRowById(
  db: SupabaseClient,
  id: string,
): Promise<IncomeRecord | null> {
  const { data, error } = await db
    .from('site_income')
    .select(INCOME_SELECT)
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    return null;
  }

  return mapIncomeRow(data as unknown as DbIncomeRow);
}

export async function getIncomeSite(
  db: SupabaseClient,
  siteId: string,
): Promise<IncomeSite | null> {
  const { data, error } = await db
    .from('sites')
    .select('id,name,client_name')
    .eq('id', siteId)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    return null;
  }

  const site = data as {
    id: string;
    name: string;
    client_name: string | null;
  };

  return {
    id: site.id,
    name: site.name,
    clientName: site.client_name ?? '',
  };
}

export async function getNextIncomeNumber(
  db: SupabaseClient,
  year: number,
): Promise<string> {
  const { data, error } = await db.rpc('next_doc_no', {
    p_prefix: 'IN',
    p_year: year,
  });

  if (error) {
    throw fromSupabaseError(error);
  }

  if (typeof data !== 'string' || data.length === 0) {
    throw AppError.internal();
  }

  return data;
}

export interface CreateIncomeRecordInput {
  incomeNo: string;
  siteId: string;
  incomeDate: string;
  amountPaise: number;
  receivedPaise: number;
  status: IncomeStatus;
  reference: string | null;
  remarks: string | null;
  createdBy: string;
}

export async function insertIncomeRow(
  db: SupabaseClient,
  input: CreateIncomeRecordInput,
): Promise<IncomeRecord> {
  const { data, error } = await db
    .from('site_income')
    .insert({
      income_no: input.incomeNo,
      site_id: input.siteId,
      income_date: input.incomeDate,
      amount_paise: input.amountPaise,
      received_paise: input.receivedPaise,
      status: input.status,
      reference: input.reference,
      remarks: input.remarks,
      created_by: input.createdBy,
    })
    .select(INCOME_SELECT)
    .single();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    throw AppError.internal();
  }

  return mapIncomeRow(data as unknown as DbIncomeRow);
}

export interface UpdateIncomeRecordInput {
  incomeDate?: string;
  amountPaise: number;
  receivedPaise: number;
  status: IncomeStatus;
  reference?: string | null;
  remarks?: string | null;
}

export async function updateIncomeRow(
  db: SupabaseClient,
  id: string,
  input: UpdateIncomeRecordInput,
): Promise<IncomeRecord | null> {
  const update: Record<string, unknown> = {
    income_date: input.incomeDate,
    amount_paise: input.amountPaise,
    received_paise: input.receivedPaise,
    status: input.status,
  };

  if (input.reference !== undefined) {
    update.reference = input.reference;
  }

  if (input.remarks !== undefined) {
    update.remarks = input.remarks;
  }

  if (input.incomeDate === undefined) {
    delete update.income_date;
  }

  const { data, error } = await db
    .from('site_income')
    .update(update)
    .eq('id', id)
    .is('invoice_id', null)
    .neq('status', 'CANCELLED')
    .select(INCOME_SELECT)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    return null;
  }

  return mapIncomeRow(data as unknown as DbIncomeRow);
}

export async function cancelIncomeRow(
  db: SupabaseClient,
  id: string,
  reason: string,
): Promise<IncomeRecord | null> {
  const { data, error } = await db
    .from('site_income')
    .update({
      status: 'CANCELLED',
      cancel_reason: reason,
    })
    .eq('id', id)
    .is('invoice_id', null)
    .neq('status', 'CANCELLED')
    .select(INCOME_SELECT)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    return null;
  }

  return mapIncomeRow(data as unknown as DbIncomeRow);
}
