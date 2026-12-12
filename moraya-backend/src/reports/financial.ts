
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildResult,
  fetchRows,
  type ReportColumn,
  type ReportContext,
  type ReportDefinition,
  type ReportResult,
} from './core';
import { ADVANCE_NOTE, fetchAdvanceRows } from './advances';

interface SiteRelation {
  id: string;
  name: string;
  client_name: string | null;
}

interface IncomeRow {
  id: string;
  site_id: string;
  income_date: string;
  amount_paise: number;
  received_paise: number;
  status: string;
  site: SiteRelation | SiteRelation[] | null;
}

interface ExpenseRow {
  id: string;
  site_id: string;
  expense_date: string;
  amount_paise: number;
  status: string;
  site: SiteRelation | SiteRelation[] | null;
}

interface SalaryRow {
  id: string;
  period_month: string;
  amount_paise: number;
  paid_amount_paise: number;
  status: string;
}

interface InvoiceRow {
  id: string;
  site_id: string;
  invoice_date: string;
  total_paise: number;
  paid_paise: number;
  status: string;
}

interface SiteTotals
  extends Record<string, string | number | null> {
  site: string;
  clientName: string;
  verifiedIncomePaise: number;
  verifiedExpensePaise: number;
  netBalancePaise: number;
}

interface FinancialTotals {
  verifiedIncomePaise: number;
  verifiedExpensePaise: number;
  pendingIncomePaise: number;
  pendingExpensePaise: number;
}

const SITE_NET_COLUMNS: ReportColumn[] = [
  {
    key: 'site',
    label: 'Site',
    align: 'left',
    type: 'text',
  },
  {
    key: 'clientName',
    label: 'Client',
    align: 'left',
    type: 'text',
  },
  {
    key: 'verifiedIncomePaise',
    label: 'Verified Site Income',
    align: 'right',
    type: 'money',
  },
  {
    key: 'verifiedExpensePaise',
    label: 'Verified Site Expenses',
    align: 'right',
    type: 'money',
  },
  {
    key: 'netBalancePaise',
    label: 'Site Net Balance',
    align: 'right',
    type: 'money',
  },
];

const FINANCIAL_SUMMARY_COLUMNS: ReportColumn[] = [
  {
    key: 'line',
    label: 'Description',
    align: 'left',
    type: 'text',
  },
  {
    key: 'amountPaise',
    label: 'Amount',
    align: 'right',
    type: 'money',
  },
];

const SITE_NET_NOTE =
  'Site Net Balance = Verified Site Income - Verified Site Expenses.';

const SALARY_PERIOD_NOTE =
  'Salary is counted by month, not by date range.';

const SITE_SALARY_NOTE =
  'Salary is not site-specific and is excluded when a site is selected.';

const INCOME_SELECT =
  'id,site_id,income_date,amount_paise,received_paise,status,site:sites!site_id!inner(id,name,client_name)';

const EXPENSE_SELECT =
  'id,site_id,expense_date,amount_paise,status,site:sites!site_id!inner(id,name,client_name)';

const SALARY_SELECT =
  'id,period_month,amount_paise,paid_amount_paise,status';

const INVOICE_SELECT =
  'id,site_id,invoice_date,total_paise,paid_paise,status';

function firstRelation<T>(
  value: T | T[] | null | undefined,
): T | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

function requiredSite(
  value: SiteRelation | SiteRelation[] | null,
): SiteRelation {
  const site = firstRelation(value);

  if (!site) {
    throw new Error('Financial report row is missing its site relation.');
  }

  return site;
}

function monthStart(value: string): string {
  return value.slice(0, 7);
}

function monthEnd(value: string): string {
  return value.slice(0, 7);
}

function escapeLike(value: string): string {
  return value.replace(/[%_]/g, '\\$&');
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function applySiteFilters(
  query: any,
  filters: ReportContext['filters'],
  siteColumn = 'site_id',
): any {
  let configured = query;

  if (filters.siteId) {
    configured = configured.eq(siteColumn, filters.siteId);
  }

  if (filters.client) {
    const client = `%${escapeLike(filters.client)}%`;

    configured = configured.ilike('site.client_name', client);
  }

  return configured;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

async function fetchIncomeRows(
  db: SupabaseClient,
  from: string,
  to: string,
  filters: ReportContext['filters'],
): Promise<IncomeRow[]> {
  return fetchRows<IncomeRow>(async (rangeFrom, rangeTo) => {
    let query = db
      .from('site_income')
      .select(INCOME_SELECT)
      .gte('income_date', from)
      .lte('income_date', to);

    query = applySiteFilters(query, filters);

    query = query
      .neq('status', 'CANCELLED')
      .order('income_date', { ascending: true })
      .order('id', { ascending: true })
      .range(rangeFrom, rangeTo);

    const result = await query;

    return {
      data: result.data as IncomeRow[] | null,
      error: result.error,
    };
  });
}

async function fetchExpenseRows(
  db: SupabaseClient,
  from: string,
  to: string,
  filters: ReportContext['filters'],
): Promise<ExpenseRow[]> {
  return fetchRows<ExpenseRow>(async (rangeFrom, rangeTo) => {
    let query = db
      .from('expenses')
      .select(EXPENSE_SELECT)
      .gte('expense_date', from)
      .lte('expense_date', to)
      .in('status', [
        'VERIFIED',
        'PENDING_VERIFICATION',
        'CHANGES_REQUESTED',
      ]);

    query = applySiteFilters(query, filters);

    query = query
      .order('expense_date', { ascending: true })
      .order('id', { ascending: true })
      .range(rangeFrom, rangeTo);

    const result = await query;

    return {
      data: result.data as ExpenseRow[] | null,
      error: result.error,
    };
  });
}

async function fetchSalaryRows(
  db: SupabaseClient,
  from: string,
  to: string,
): Promise<SalaryRow[]> {
  return fetchRows<SalaryRow>(async (rangeFrom, rangeTo) => {
    const result = await db
      .from('salary_records')
      .select(SALARY_SELECT)
      .gte('period_month', monthStart(from))
      .lte('period_month', monthEnd(to))
      .neq('status', 'CANCELLED')
      .order('period_month', { ascending: true })
      .order('id', { ascending: true })
      .range(rangeFrom, rangeTo);

    return {
      data: result.data as SalaryRow[] | null,
      error: result.error,
    };
  });
}

async function fetchInvoiceRows(
  db: SupabaseClient,
  from: string,
  to: string,
  filters: ReportContext['filters'],
): Promise<InvoiceRow[]> {
  return fetchRows<InvoiceRow>(async (rangeFrom, rangeTo) => {
    let query = db
      .from('invoices')
      .select(INVOICE_SELECT)
      .gte('invoice_date', from)
      .lte('invoice_date', to)
      .in('status', [
        'ISSUED',
        'PARTIALLY_PAID',
        'PAID',
      ]);

    if (filters.siteId) {
      query = query.eq('site_id', filters.siteId);
    }

    if (filters.client) {
      query = query.ilike(
        'client_name',
        `%${escapeLike(filters.client)}%`,
      );
    }

    query = query
      .order('invoice_date', { ascending: true })
      .order('id', { ascending: true })
      .range(rangeFrom, rangeTo);

    const result = await query;

    return {
      data: result.data as InvoiceRow[] | null,
      error: result.error,
    };
  });
}

function calculateSiteTotals(
  incomeRows: IncomeRow[],
  expenseRows: ExpenseRow[],
): {
  rows: SiteTotals[];
  totals: FinancialTotals;
} {
  const grouped = new Map<
    string,
    {
      site: SiteRelation;
      verifiedIncomePaise: number;
      verifiedExpensePaise: number;
    }
  >();

  const getGroup = (site: SiteRelation) => {
    const existing = grouped.get(site.id);

    if (existing) {
      return existing;
    }

    const created = {
      site,
      verifiedIncomePaise: 0,
      verifiedExpensePaise: 0,
    };

    grouped.set(site.id, created);

    return created;
  };

  const totals: FinancialTotals = {
    verifiedIncomePaise: 0,
    verifiedExpensePaise: 0,
    pendingIncomePaise: 0,
    pendingExpensePaise: 0,
  };

  for (const row of incomeRows) {
    const site = requiredSite(row.site);
    const amount = Number(row.amount_paise);
    const received = Number(row.received_paise);

    const group = getGroup(site);

    group.verifiedIncomePaise += received;
    totals.verifiedIncomePaise += received;

    if (
      row.status === 'PENDING' ||
      row.status === 'PARTIALLY_RECEIVED'
    ) {
      totals.pendingIncomePaise += Math.max(
        0,
        amount - received,
      );
    }
  }

  for (const row of expenseRows) {
    const site = requiredSite(row.site);
    const amount = Number(row.amount_paise);

    if (row.status === 'VERIFIED') {
      const group = getGroup(site);

      group.verifiedExpensePaise += amount;
      totals.verifiedExpensePaise += amount;
    } else if (
      row.status === 'PENDING_VERIFICATION' ||
      row.status === 'CHANGES_REQUESTED'
    ) {
      totals.pendingExpensePaise += amount;
    }
  }

  const rows: SiteTotals[] = [...grouped.values()]
    .map((group) => ({
      site: group.site.name,
      clientName: group.site.client_name ?? '',
      verifiedIncomePaise: group.verifiedIncomePaise,
      verifiedExpensePaise: group.verifiedExpensePaise,
      netBalancePaise: computeNetBalance(
        group.verifiedIncomePaise,
        group.verifiedExpensePaise,
      ),
    }))
    .sort((a, b) => a.site.localeCompare(b.site));

  return { rows, totals };
}

/**
 * Pure calculation: verified income minus verified expenses.
 * The result may be negative.
 */
export function computeNetBalance(
  incomePaise: number,
  expensePaise: number,
): number {
  return incomePaise - expensePaise;
}

/**
 * Report 13:
 * Site Net Balance Invoice
 */
async function buildSiteNetBalance(
  ctx: ReportContext,
): Promise<ReportResult> {
  const [incomeRows, expenseRows] = await Promise.all([
    fetchIncomeRows(
      ctx.db,
      ctx.filters.from,
      ctx.filters.to,
      ctx.filters,
    ),
    fetchExpenseRows(
      ctx.db,
      ctx.filters.from,
      ctx.filters.to,
      ctx.filters,
    ),
  ]);

  const { rows, totals } = calculateSiteTotals(
    incomeRows,
    expenseRows,
  );

  return buildResult(
    {
      key: 'site-net-balance',
      title: 'Site Net Balance Invoice',
    },
    ctx,
    {
      official: true,
      columns: SITE_NET_COLUMNS,
      rows,
      totals: {
        verifiedIncomePaise: totals.verifiedIncomePaise,
        verifiedExpensePaise: totals.verifiedExpensePaise,
        netBalancePaise: computeNetBalance(
          totals.verifiedIncomePaise,
          totals.verifiedExpensePaise,
        ),
      },
      pending: {
        pendingIncomePaise: totals.pendingIncomePaise,
        pendingExpensePaise: totals.pendingExpensePaise,
      },
      notes: [SITE_NET_NOTE],
    },
  );
}

/**
 * Report 14:
 * Overall Financial Summary Invoice
 */
async function buildOverallFinancialSummary(
  ctx: ReportContext,
): Promise<ReportResult> {
  const salaryPromise = ctx.filters.siteId
    ? Promise.resolve([] as SalaryRow[])
    : fetchSalaryRows(
        ctx.db,
        ctx.filters.from,
        ctx.filters.to,
      );

  const [
    incomeRows,
    expenseRows,
    salaryRows,
    invoiceRows,
    advanceRows,
  ] = await Promise.all([
    fetchIncomeRows(
      ctx.db,
      ctx.filters.from,
      ctx.filters.to,
      ctx.filters,
    ),
    fetchExpenseRows(
      ctx.db,
      ctx.filters.from,
      ctx.filters.to,
      ctx.filters,
    ),
    salaryPromise,
    fetchInvoiceRows(
      ctx.db,
      ctx.filters.from,
      ctx.filters.to,
      ctx.filters,
    ),
    ctx.filters.siteId
      ? Promise.resolve([])
      : fetchAdvanceRows(ctx.db, ctx.filters),
  ]);

  // Shown for information only: it does not change any salary figure or balance.
  const advancePaise = advanceRows.reduce(
    (total, row) => total + Number(row.amount_paise),
    0,
  );

  const { totals: siteTotals } = calculateSiteTotals(
    incomeRows,
    expenseRows,
  );

  let salaryPaidPaise = 0;
  let salaryPendingPaise = 0;

  for (const row of salaryRows) {
    if (row.status === 'CANCELLED') {
      continue;
    }

    const amount = Number(row.amount_paise);
    const paid = Number(row.paid_amount_paise);

    salaryPaidPaise += paid;
    salaryPendingPaise += amount - paid;
  }

  let invoicedPaise = 0;
  let invoiceOutstandingPaise = 0;

  for (const row of invoiceRows) {
    const total = Number(row.total_paise);
    const paid = Number(row.paid_paise);

    invoicedPaise += total;
    invoiceOutstandingPaise += total - paid;
  }

  const siteNetBalancePaise = computeNetBalance(
    siteTotals.verifiedIncomePaise,
    siteTotals.verifiedExpensePaise,
  );

  const afterSalaryBalancePaise =
    siteNetBalancePaise - salaryPaidPaise;

  const salaryExcluded = Boolean(ctx.filters.siteId);

  const rows = [
    {
      line: 'Verified Site Income',
      amountPaise: siteTotals.verifiedIncomePaise,
    },
    {
      line: 'Verified Site Expenses',
      amountPaise: siteTotals.verifiedExpensePaise,
    },
    {
      line: 'Site Net Balance',
      amountPaise: siteNetBalancePaise,
    },
    {
      line: 'Salary Paid',
      amountPaise: salaryExcluded ? 0 : salaryPaidPaise,
    },
    {
      line: 'After Salary Balance',
      amountPaise: salaryExcluded
        ? siteNetBalancePaise
        : afterSalaryBalancePaise,
    },
    {
      line: 'Pending Site Income',
      amountPaise: siteTotals.pendingIncomePaise,
    },
    {
      line: 'Pending Expenses',
      amountPaise: siteTotals.pendingExpensePaise,
    },
    {
      line: 'Salary Pending',
      amountPaise: salaryExcluded ? 0 : salaryPendingPaise,
    },
    {
      line: 'Advance Given (not part of salary)',
      amountPaise: advancePaise,
    },
    {
      line: 'Invoiced (issued invoices)',
      amountPaise: invoicedPaise,
    },
    {
      line: 'Invoice Outstanding',
      amountPaise: invoiceOutstandingPaise,
    },
  ];

  const notes = [SALARY_PERIOD_NOTE, ADVANCE_NOTE];

  if (salaryExcluded) {
    notes.push(SITE_SALARY_NOTE);
  }

  return buildResult(
    {
      key: 'overall-financial-summary',
      title: 'Overall Financial Summary Invoice',
    },
    ctx,
    {
      official: true,
      columns: FINANCIAL_SUMMARY_COLUMNS,
      rows,
      totals: {
        siteNetBalancePaise,
        afterSalaryBalancePaise: salaryExcluded
          ? siteNetBalancePaise
          : afterSalaryBalancePaise,
      },
      pending: null,
      notes,
    },
  );
}

export const financialReports: ReportDefinition[] = [
  {
    key: 'site-net-balance',
    title: 'Site Net Balance Invoice',
    group: 'FINANCIAL',
    requiredFilters: [],
    permissions: ['income_management'],
    build: buildSiteNetBalance,
  },
  {
    key: 'overall-financial-summary',
    title: 'Overall Financial Summary Invoice',
    group: 'FINANCIAL',
    requiredFilters: [],
    permissions: [
      'income_management',
      'salary_management',
    ],
    build: buildOverallFinancialSummary,
  },
];
