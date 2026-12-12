
import type { SupabaseClient } from '@supabase/supabase-js';
import type { InvoiceStatus } from '../../types/env';
import { AppError, fromSupabaseError } from '../../lib/errors';
import type { InvoiceListQuery } from './schemas';

export interface InvoiceItem {
  lineNo: number;
  description: string;
  quantity: number;
  unit: string;
  ratePaise: number;
  amountPaise: number;
}

export interface InvoiceDto {
  id: string;
  invoiceNo: string | null;
  fy: string | null;
  clientName: string;
  site: {
    id: string;
    name: string;
    location: string;
  };
  invoiceDate: string;
  periodFrom: string | null;
  periodTo: string | null;
  status: InvoiceStatus;
  items: InvoiceItem[];
  visitDates: string[];
  totalPaise: number;
  paidPaise: number;
  outstandingPaise: number;
  amountInWords: string;
  remarks: string | null;
  cancelReason: string | null;
  issuedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type InvoiceListItem = Omit<
  InvoiceDto,
  'items' | 'visitDates'
>;

export interface InvoiceTotals {
  totalPaise: number;
  paidPaise: number;
  outstandingPaise: number;
}

export interface InvoiceListResult {
  rows: InvoiceListItem[];
  total: number;
  totals: InvoiceTotals;
  totalsApproximate: boolean;
}

export interface InvoiceSite {
  id: string;
  name: string;
  location: string;
  clientName: string;
  defaultRatePaise: number | null;
}

interface DbSite {
  id: string;
  name: string;
  location: string;
  client_name: string;
  default_rate_paise: number | null;
}

interface DbInvoiceItem {
  line_no: number;
  description: string;
  quantity: number;
  unit: string;
  rate_paise: number;
  amount_paise: number;
}

interface DbVisitDate {
  visit_date: string;
}

interface DbInvoiceRow {
  id: string;
  invoice_no: string | null;
  fy: string | null;
  client_name: string;
  site_id: string;
  invoice_date: string;
  period_from: string | null;
  period_to: string | null;
  status: InvoiceStatus;
  total_paise: number;
  paid_paise: number;
  amount_in_words: string;
  remarks: string | null;
  cancel_reason: string | null;
  issued_at: string | null;
  created_at: string;
  updated_at: string;
  site: DbSite | null;
  items?: DbInvoiceItem[];
  visit_dates?: DbVisitDate[];
}

interface DbInvoiceTotalRow {
  total_paise: number;
  paid_paise: number;
  status: InvoiceStatus;
}

interface DbWorkDateRow {
  work_date: string;
  status?: string;
}

interface DbSettingRow {
  key: string;
  value: unknown;
}

const INVOICE_SELECT =
  '*, site:sites!site_id!inner(id,name,location,client_name,default_rate_paise), items:invoice_items(line_no,description,quantity,unit,rate_paise,amount_paise), visit_dates:invoice_visit_dates(visit_date)';

const SORT_COLUMNS: Record<
  InvoiceListQuery['sort'],
  { column: string; ascending: boolean }
> = {
  'invoiceDate:asc': { column: 'invoice_date', ascending: true },
  'invoiceDate:desc': { column: 'invoice_date', ascending: false },
  'invoiceNo:asc': { column: 'invoice_no', ascending: true },
  'invoiceNo:desc': { column: 'invoice_no', ascending: false },
  'totalPaise:asc': { column: 'total_paise', ascending: true },
  'totalPaise:desc': { column: 'total_paise', ascending: false },
  'createdAt:asc': { column: 'created_at', ascending: true },
  'createdAt:desc': { column: 'created_at', ascending: false },
};

function escapeLike(value: string): string {
  return value.replace(/[%_]/g, '\\$&');
}

function mapItems(items: DbInvoiceItem[] | undefined): InvoiceItem[] {
  return (items ?? [])
    .slice()
    .sort((a, b) => a.line_no - b.line_no)
    .map((item) => ({
      lineNo: item.line_no,
      description: item.description,
      quantity: Number(item.quantity),
      unit: item.unit,
      ratePaise: Number(item.rate_paise),
      amountPaise: Number(item.amount_paise),
    }));
}

function mapInvoiceRow(row: DbInvoiceRow): InvoiceDto {
  if (!row.site) {
    throw AppError.internal();
  }

  const totalPaise = Number(row.total_paise);
  const paidPaise = Number(row.paid_paise);

  return {
    id: row.id,
    invoiceNo: row.invoice_no,
    fy: row.fy,
    clientName: row.client_name,
    site: {
      id: row.site.id,
      name: row.site.name,
      location: row.site.location,
    },
    invoiceDate: row.invoice_date,
    periodFrom: row.period_from,
    periodTo: row.period_to,
    status: row.status,
    items: mapItems(row.items),
    visitDates: (row.visit_dates ?? [])
      .map((item) => item.visit_date)
      .sort(),
    totalPaise,
    paidPaise,
    outstandingPaise:
      row.status === 'CANCELLED'
        ? 0
        : totalPaise - paidPaise,
    amountInWords: row.amount_in_words,
    remarks: row.remarks,
    cancelReason: row.cancel_reason,
    issuedAt: row.issued_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toListItem(invoice: InvoiceDto): InvoiceListItem {
  const {
    items: _items,
    visitDates: _visitDates,
    ...listItem
  } = invoice;

  return listItem;
}

export function mapInvoiceListRow(row: DbInvoiceRow): InvoiceListItem {
  return toListItem(mapInvoiceRow(row));
}

export async function getInvoiceSite(
  db: SupabaseClient,
  siteId: string,
): Promise<InvoiceSite | null> {
  const { data, error } = await db
    .from('sites')
    .select('id,name,location,client_name,default_rate_paise')
    .eq('id', siteId)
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
    location: data.location,
    clientName: data.client_name,
    defaultRatePaise:
      data.default_rate_paise === null
        ? null
        : Number(data.default_rate_paise),
  };
}

export async function listInvoiceRows(
  db: SupabaseClient,
  query: InvoiceListQuery,
): Promise<InvoiceListResult> {
  const sort = SORT_COLUMNS[query.sort];
  const from = (query.page - 1) * query.pageSize;
  const to = from + query.pageSize - 1;

  let listQuery = db
    .from('invoices')
    .select(
      'id,invoice_no,fy,client_name,site_id,invoice_date,period_from,period_to,status,total_paise,paid_paise,amount_in_words,remarks,cancel_reason,issued_at,created_at,updated_at,site:sites!site_id!inner(id,name,location,client_name,default_rate_paise)',
      { count: 'exact' },
    );

  let totalsQuery = db
    .from('invoices')
    .select('total_paise,paid_paise,status', { count: 'exact' });

  if (query.status) {
    listQuery = listQuery.eq('status', query.status);
    totalsQuery = totalsQuery.eq('status', query.status);
  }

  if (query.siteId) {
    listQuery = listQuery.eq('site_id', query.siteId);
    totalsQuery = totalsQuery.eq('site_id', query.siteId);
  }

  if (query.clientName) {
    const client = `%${escapeLike(query.clientName)}%`;
    listQuery = listQuery.ilike('client_name', client);
    totalsQuery = totalsQuery.ilike('client_name', client);
  }

  if (query.from) {
    listQuery = listQuery.gte('invoice_date', query.from);
    totalsQuery = totalsQuery.gte('invoice_date', query.from);
  }

  if (query.to) {
    listQuery = listQuery.lte('invoice_date', query.to);
    totalsQuery = totalsQuery.lte('invoice_date', query.to);
  }

  if (query.q) {
    const search = `%${escapeLike(query.q)}%`;
    const safeSearch = search
      .replace(/,/g, '\\,')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');

    const filter = `invoice_no.ilike.${safeSearch},client_name.ilike.${safeSearch}`;

    listQuery = listQuery.or(filter);
    totalsQuery = totalsQuery.or(filter);
  }

  listQuery = listQuery
    .order(sort.column, { ascending: sort.ascending })
    .order('created_at', { ascending: false })
    .range(from, to);

  totalsQuery = totalsQuery
    .in('status', ['ISSUED', 'PARTIALLY_PAID', 'PAID'])
    .range(0, 4999);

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

  const totalRows =
    (totalsResult.data ?? []) as unknown as DbInvoiceTotalRow[];

  let totalPaise = 0;
  let paidPaise = 0;
  let outstandingPaise = 0;

  for (const row of totalRows) {
    const total = Number(row.total_paise);
    const paid = Number(row.paid_paise);

    totalPaise += total;
    paidPaise += paid;
    outstandingPaise += total - paid;
  }

  return {
    rows: ((listResult.data ?? []) as unknown as DbInvoiceRow[])
      .map(mapInvoiceListRow),
    total: listResult.count ?? 0,
    totals: {
      totalPaise,
      paidPaise,
      outstandingPaise,
    },
    totalsApproximate: (totalsResult.count ?? 0) > 5000,
  };
}

export async function getInvoiceRowById(
  db: SupabaseClient,
  id: string,
): Promise<InvoiceDto | null> {
  const { data, error } = await db
    .from('invoices')
    .select(INVOICE_SELECT)
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    return null;
  }

  return mapInvoiceRow(data as unknown as DbInvoiceRow);
}

/**
 * Work entries that count as a site visit. Every entry an employee has
 * submitted counts the moment it is submitted (PENDING_VERIFICATION) and
 * stays counted once verified. Drafts, entries sent back for changes and
 * rejected / cancelled entries do not.
 */
export const VISIT_COUNTING_STATUSES = [
  'PENDING_VERIFICATION',
  'VERIFIED',
] as const;

export interface SiteVisit {
  /** The work day (one visit = one work day at the site). */
  date: string;
  /** Employee work entries recorded for the site on that day. */
  entries: number;
  /** How many of those entries are already verified. */
  verifiedEntries: number;
}

/**
 * Visits for a site, one per work day, built from employee work entries.
 * `from` / `to` are optional; leave both out to get every visit.
 */
export async function getSiteVisits(
  db: SupabaseClient,
  siteId: string,
  from?: string,
  to?: string,
): Promise<SiteVisit[]> {
  let query = db
    .from('work_entries')
    .select('work_date,status')
    .eq('site_id', siteId)
    .in('status', [...VISIT_COUNTING_STATUSES]);

  if (from) query = query.gte('work_date', from);
  if (to) query = query.lte('work_date', to);

  const { data, error } = await query
    .order('work_date', { ascending: true })
    .range(0, 4999);

  if (error) {
    throw fromSupabaseError(error);
  }

  const byDate = new Map<string, SiteVisit>();

  for (const row of (data ?? []) as DbWorkDateRow[]) {
    const visit = byDate.get(row.work_date) ?? {
      date: row.work_date,
      entries: 0,
      verifiedEntries: 0,
    };
    visit.entries += 1;
    if (row.status === 'VERIFIED') visit.verifiedEntries += 1;
    byDate.set(row.work_date, visit);
  }

  return [...byDate.values()].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}

/** Kept for callers that only need the dates. */
export async function getVisitDates(
  db: SupabaseClient,
  siteId: string,
  from?: string,
  to?: string,
): Promise<string[]> {
  return (await getSiteVisits(db, siteId, from, to)).map(
    (visit) => visit.date,
  );
}

/**
 * Visit dates of this site that are already on a live (non-cancelled)
 * invoice, so they are not billed twice. `exceptInvoiceId` leaves out the
 * invoice being edited.
 */
export async function getBilledVisitDates(
  db: SupabaseClient,
  siteId: string,
  exceptInvoiceId?: string,
): Promise<string[]> {
  const { data, error } = await db
    .from('invoice_visit_dates')
    .select(
      'visit_date,invoice_id,invoice:invoices!inner(site_id,status)',
    )
    .eq('invoice.site_id', siteId)
    .neq('invoice.status', 'CANCELLED')
    .range(0, 4999);

  if (error) {
    throw fromSupabaseError(error);
  }

  const rows = (data ?? []) as unknown as {
    visit_date: string;
    invoice_id: string;
  }[];

  return [
    ...new Set(
      rows
        .filter((row) => row.invoice_id !== exceptInvoiceId)
        .map((row) => row.visit_date),
    ),
  ].sort();
}

export async function insertInvoiceRow(
  db: SupabaseClient,
  input: {
    siteId: string;
    clientName: string;
    invoiceDate: string;
    periodFrom: string | null;
    periodTo: string | null;
    totalPaise: number;
    amountInWords: string;
    remarks: string | null;
    createdBy: string;
  },
): Promise<string> {
  const { data, error } = await db
    .from('invoices')
    .insert({
      site_id: input.siteId,
      client_name: input.clientName,
      invoice_date: input.invoiceDate,
      period_from: input.periodFrom,
      period_to: input.periodTo,
      status: 'DRAFT',
      total_paise: input.totalPaise,
      paid_paise: 0,
      amount_in_words: input.amountInWords,
      remarks: input.remarks,
      created_by: input.createdBy,
    })
    .select('id')
    .single();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    throw AppError.internal();
  }

  return data.id;
}

export async function insertInvoiceItems(
  db: SupabaseClient,
  invoiceId: string,
  items: InvoiceItem[],
): Promise<void> {
  if (items.length === 0) {
    return;
  }

  const { error } = await db
    .from('invoice_items')
    .insert(
      items.map((item) => ({
        invoice_id: invoiceId,
        line_no: item.lineNo,
        description: item.description,
        quantity: item.quantity,
        unit: item.unit,
        rate_paise: item.ratePaise,
        amount_paise: item.amountPaise,
      })),
    );

  if (error) {
    throw fromSupabaseError(error);
  }
}

export async function insertInvoiceVisitDates(
  db: SupabaseClient,
  invoiceId: string,
  dates: string[],
): Promise<void> {
  if (dates.length === 0) {
    return;
  }

  const { error } = await db
    .from('invoice_visit_dates')
    .insert(
      dates.map((visitDate) => ({
        invoice_id: invoiceId,
        visit_date: visitDate,
      })),
    );

  if (error) {
    throw fromSupabaseError(error);
  }
}

export async function deleteInvoiceChildren(
  db: SupabaseClient,
  invoiceId: string,
): Promise<void> {
  const [itemsResult, datesResult] = await Promise.all([
    db.from('invoice_items').delete().eq('invoice_id', invoiceId),
    db.from('invoice_visit_dates').delete().eq('invoice_id', invoiceId),
  ]);

  if (itemsResult.error) {
    throw fromSupabaseError(itemsResult.error);
  }

  if (datesResult.error) {
    throw fromSupabaseError(datesResult.error);
  }
}

export async function deleteInvoiceRow(
  db: SupabaseClient,
  invoiceId: string,
): Promise<void> {
  const { error } = await db
    .from('invoices')
    .delete()
    .eq('id', invoiceId)
    .eq('status', 'DRAFT');

  if (error) {
    throw fromSupabaseError(error);
  }
}

export async function updateInvoiceDraft(
  db: SupabaseClient,
  id: string,
  input: {
    siteId: string;
    clientName: string;
    invoiceDate: string;
    periodFrom: string | null;
    periodTo: string | null;
    totalPaise: number;
    amountInWords: string;
    remarks: string | null;
  },
): Promise<boolean> {
  const { data, error } = await db
    .from('invoices')
    .update({
      site_id: input.siteId,
      client_name: input.clientName,
      invoice_date: input.invoiceDate,
      period_from: input.periodFrom,
      period_to: input.periodTo,
      total_paise: input.totalPaise,
      amount_in_words: input.amountInWords,
      remarks: input.remarks,
    })
    .eq('id', id)
    .eq('status', 'DRAFT')
    .select('id')
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  return data !== null;
}

export async function cancelInvoiceDraftOrUnpaid(
  db: SupabaseClient,
  id: string,
  reason: string,
): Promise<boolean> {
  const { data, error } = await db
    .from('invoices')
    .update({
      status: 'CANCELLED',
      cancel_reason: reason,
    })
    .eq('id', id)
    .in('status', ['DRAFT', 'ISSUED'])
    .eq('paid_paise', 0)
    .select('id')
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  return data !== null;
}

export async function issueInvoice(
  db: SupabaseClient,
  invoiceId: string,
  actorId: string,
): Promise<void> {
  const { error } = await db.rpc('issue_invoice', {
    p_invoice_id: invoiceId,
    p_actor_id: actorId,
  });

  if (error) {
    throw fromSupabaseError(error);
  }
}

export async function getSettingsValues(
  db: SupabaseClient,
): Promise<Record<string, unknown>> {
  const { data, error } = await db
    .from('settings')
    .select('key,value')
    .in('key', ['company', 'bank', 'invoice', 'signature']);

  if (error) {
    throw fromSupabaseError(error);
  }

  const values: Record<string, unknown> = {};

  for (const row of (data ?? []) as DbSettingRow[]) {
    values[row.key] = row.value;
  }

  return values;
}

/**
 * Atomically updates a DRAFT invoice and (optionally) replaces its items and
 * visit dates in ONE database transaction (SQL function update_invoice_draft).
 *
 * Returns false when the invoice is not a DRAFT any more (nothing is changed).
 * items / visitDates = null means "leave existing children untouched".
 */
export async function updateInvoiceDraftAtomic(
  db: SupabaseClient,
  id: string,
  input: {
    siteId: string;
    clientName: string;
    invoiceDate: string;
    periodFrom: string | null;
    periodTo: string | null;
    totalPaise: number;
    amountInWords: string;
    remarks: string | null;
    items: InvoiceItem[] | null;
    visitDates: string[] | null;
  },
): Promise<boolean> {
  const { data, error } = await db.rpc('update_invoice_draft', {
    p_invoice_id: id,
    p_site_id: input.siteId,
    p_client_name: input.clientName,
    p_invoice_date: input.invoiceDate,
    p_period_from: input.periodFrom,
    p_period_to: input.periodTo,
    p_total_paise: input.totalPaise,
    p_amount_in_words: input.amountInWords,
    p_remarks: input.remarks,
    p_items:
      input.items === null
        ? null
        : input.items.map((item) => ({
            line_no: item.lineNo,
            description: item.description,
            quantity: item.quantity,
            unit: item.unit,
            rate_paise: item.ratePaise,
            amount_paise: item.amountPaise,
          })),
    p_visit_dates: input.visitDates,
  });

  if (error) {
    throw fromSupabaseError(error);
  }

  return data === true;
}
