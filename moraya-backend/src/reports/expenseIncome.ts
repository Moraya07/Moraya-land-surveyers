
import type { ReportDefinition, ReportResult } from './core';
import { fetchRows, buildResult } from './core';

type Relation<T> = T | T[] | null;

interface ExpenseDbRow {
  id: string;
  expense_no: string;
  work_entry_id: string;
  expense_date: string;
  amount_paise: number;
  category: string;
  remarks: string | null;
  status: string;
  employee: Relation<{
    id: string;
    name: string;
    employee_code: string;
    designation?: string | null;
  }>;
  site: Relation<{
    id: string;
    name: string;
    location?: string | null;
    client_name?: string | null;
  }>;
  work_entry: Relation<{
    entry_no: string;
  }>;
}

interface IncomeDbRow {
  id: string;
  income_no: string;
  site_id: string;
  income_date: string;
  amount_paise: number;
  received_paise: number;
  reference: string | null;
  remarks: string | null;
  status: string;
  invoice_id: string | null;
  site: Relation<{
    id: string;
    name: string;
    location?: string | null;
    client_name?: string | null;
  }>;
  invoice: Relation<{
    invoice_no: string | null;
  }>;
}

function first<T>(relation: Relation<T>): T | null {
  if (Array.isArray(relation)) {
    return relation[0] ?? null;
  }

  return relation ?? null;
}

function money(value: unknown): number {
  return Number(value ?? 0);
}

function matchesClient(
  clientName: string | null | undefined,
  filter: string | undefined,
): boolean {
  if (!filter) return true;
  return (clientName ?? '').toLowerCase().includes(filter.toLowerCase());
}

function expenseScope(
  row: ExpenseDbRow,
  filters: {
    siteId?: string;
    employeeId?: string;
    client?: string;
  },
): boolean {
  const site = first(row.site);
  const employee = first(row.employee);

  if (filters.siteId && site?.id !== filters.siteId) {
    return false;
  }

  if (filters.employeeId && employee?.id !== filters.employeeId) {
    return false;
  }

  if (!matchesClient(site?.client_name, filters.client)) {
    return false;
  }

  return true;
}

function incomeScope(
  row: IncomeDbRow,
  filters: {
    siteId?: string;
    client?: string;
  },
): boolean {
  const site = first(row.site);

  if (filters.siteId && row.site_id !== filters.siteId) {
    return false;
  }

  if (!matchesClient(site?.client_name, filters.client)) {
    return false;
  }

  return true;
}

async function loadExpenses(ctx: Parameters<ReportDefinition['build']>[0]) {
  const { db, filters } = ctx;

  const query = (from: number, to: number) =>
    db
      .from('expenses')
      .select(
        '*, site:sites!site_id(id,name,location,client_name), employee:employees!employee_id(id,name,employee_code,designation), work_entry:work_entries!work_entry_id(entry_no)',
      )
      .gte('expense_date', filters.from)
      .lte('expense_date', filters.to)
      .order('expense_date', { ascending: true })
      .order('expense_no', { ascending: true })
      .range(from, to);

  const rows = await fetchRows<ExpenseDbRow>(query);

  return rows.filter((row) => expenseScope(row, filters));
}

async function loadIncome(ctx: Parameters<ReportDefinition['build']>[0]) {
  const { db, filters } = ctx;

  const query = (from: number, to: number) =>
    db
      .from('site_income')
      .select(
        '*, site:sites!site_id!inner(id,name,location,client_name), invoice:invoices!invoice_id(invoice_no)',
      )
      .gte('income_date', filters.from)
      .lte('income_date', filters.to)
      .order('income_date', { ascending: true })
      .order('income_no', { ascending: true })
      .range(from, to);

  const rows = await fetchRows<IncomeDbRow>(query);

  return rows.filter((row) => incomeScope(row, filters));
}

function expenseStatus(
  rows: ExpenseDbRow[],
  status: string | undefined,
): ExpenseDbRow[] {
  if (status) {
    return rows.filter((row) => row.status === status);
  }

  return rows.filter((row) => row.status === 'VERIFIED');
}

function expensePending(rows: ExpenseDbRow[]): number {
  return rows
    .filter(
      (row) =>
        row.status === 'PENDING_VERIFICATION' ||
        row.status === 'CHANGES_REQUESTED',
    )
    .reduce((sum, row) => sum + money(row.amount_paise), 0);
}

function expenseOfficial(status: string | undefined): {
  official: boolean;
  notes: string[];
  pending: Record<string, number> | null;
} {
  if (!status || status === 'VERIFIED') {
    return {
      official: true,
      notes: [],
      pending: null,
    };
  }

  return {
    official: false,
    notes: [`Not official: showing ${status} records.`],
    pending: null,
  };
}

function expenseColumns(
  keys: Array<{
    key: string;
    label: string;
    align: 'left' | 'right' | 'center';
    type: 'text' | 'date' | 'money' | 'number' | 'status';
  }>,
) {
  return keys;
}

function incomeStatus(
  rows: IncomeDbRow[],
  status: string | undefined,
): IncomeDbRow[] {
  if (status) {
    return rows.filter((row) => row.status === status);
  }

  return rows.filter((row) => row.status !== 'CANCELLED');
}

function incomePending(rows: IncomeDbRow[]): number {
  return rows
    .filter(
      (row) =>
        row.status === 'PENDING' ||
        row.status === 'PARTIALLY_RECEIVED',
    )
    .reduce(
      (sum, row) =>
        sum + Math.max(0, money(row.amount_paise) - money(row.received_paise)),
      0,
    );
}

function incomeOfficial(status: string | undefined): {
  official: boolean;
  notes: string[];
} {
  if (status === 'CANCELLED') {
    return {
      official: false,
      notes: ['Not official: showing CANCELLED records.'],
    };
  }

  return {
    official: true,
    notes: [],
  };
}

const EXPENSE_STATUS_NOTE = (
  status: string | undefined,
): string[] =>
  status && status !== 'VERIFIED'
    ? [`Not official: showing ${status} records.`]
    : [];

const INCOME_STATUS_NOTE = (
  status: string | undefined,
): string[] =>
  status === 'CANCELLED'
    ? ['Not official: showing CANCELLED records.']
    : [];

function siteSubject(
  site: {
    name: string;
    location?: string | null;
    client_name?: string | null;
  } | null,
): ReportResult['subject'] {
  return {
    siteName: site?.name ?? '',
    siteLocation: site?.location ?? '',
    clientName: site?.client_name ?? '',
  };
}

function employeeSubject(
  employee: {
    name: string;
    employee_code: string;
    designation?: string | null;
  } | null,
): ReportResult['subject'] {
  return {
    employeeName: employee?.name ?? '',
    employeeCode: employee?.employee_code ?? '',
    designation: employee?.designation ?? '',
  };
}

export const expenseIncomeReports: ReportDefinition[] = [
  // ---------------------------------------------------------------------------
  // 5. Overall Site Total Expense Invoice
  // ---------------------------------------------------------------------------
  {
    key: 'overall-site-expense',
    title: 'Overall Site Total Expense Invoice',
    group: 'EXPENSE',
    requiredFilters: [],
    permissions: [],
    async build(ctx) {
      const allRows = await loadExpenses(ctx);
      const selectedRows = expenseStatus(allRows, ctx.filters.status);

      const grouped = new Map<
        string,
        {
          site: string;
          clientName: string;
          expenses: number;
          expensePaise: number;
        }
      >();

      for (const row of selectedRows) {
        const site = first(row.site);

        if (!site) continue;

        const current = grouped.get(site.id) ?? {
          site: site.name,
          clientName: site.client_name ?? '',
          expenses: 0,
          expensePaise: 0,
        };

        current.expenses += 1;
        current.expensePaise += money(row.amount_paise);

        grouped.set(site.id, current);
      }

      const rows = [...grouped.values()].sort((a, b) =>
        a.site.localeCompare(b.site),
      );

      const totals = rows.reduce(
        (sum, row) => ({
          expenses: sum.expenses + row.expenses,
          expensePaise: sum.expensePaise + row.expensePaise,
        }),
        {
          expenses: 0,
          expensePaise: 0,
        },
      );

      const statusInfo = expenseOfficial(ctx.filters.status);

      return buildResult(
        { key: 'overall-site-expense', title: 'Overall Site Total Expense Invoice' },
        ctx,
        {
          official: statusInfo.official,
          columns: expenseColumns([
            { key: 'site', label: 'Site', align: 'left', type: 'text' },
            { key: 'clientName', label: 'Client', align: 'left', type: 'text' },
            { key: 'expenses', label: 'Expenses', align: 'right', type: 'number' },
            { key: 'expensePaise', label: 'Expense Amount', align: 'right', type: 'money' },
          ]),
          rows,
          totals,
          pending:
            ctx.filters.status && ctx.filters.status !== 'VERIFIED'
              ? null
              : {
                  pendingPaise: expensePending(allRows),
                },
          notes: statusInfo.notes,
        },
      );
    },
  },

  // ---------------------------------------------------------------------------
  // 6. Individual Site Expense Invoice
  // ---------------------------------------------------------------------------
  {
    key: 'individual-site-expense',
    title: 'Individual Site Expense Invoice',
    group: 'EXPENSE',
    requiredFilters: ['siteId'],
    permissions: [],
    async build(ctx) {
      const allRows = await loadExpenses(ctx);
      const selectedRows = expenseStatus(allRows, ctx.filters.status);

      const siteRow = selectedRows.find(
        (row) => first(row.site)?.id === ctx.filters.siteId,
      );

      const site = first(siteRow?.site ?? null);

      const rows = selectedRows
        .filter((row) => first(row.site)?.id === ctx.filters.siteId)
        .map((row) => {
          const employee = first(row.employee);
          const workEntry = first(row.work_entry);

          return {
            date: row.expense_date,
            expenseNo: row.expense_no,
            employee: employee?.name ?? '',
            workEntryNo: workEntry?.entry_no ?? '',
            category: row.category,
            remarks: row.remarks,
            expensePaise: money(row.amount_paise),
          };
        })
        .sort((a, b) => a.date.localeCompare(b.date));

      const totals = rows.reduce(
        (sum, row) => ({
          expenses: sum.expenses + 1,
          expensePaise: sum.expensePaise + row.expensePaise,
        }),
        {
          expenses: 0,
          expensePaise: 0,
        },
      );

      const statusInfo = expenseOfficial(ctx.filters.status);

      return buildResult(
        { key: 'individual-site-expense', title: 'Individual Site Expense Invoice' },
        ctx,
        {
          official: statusInfo.official,
          subject: siteSubject(site),
          columns: expenseColumns([
            { key: 'date', label: 'Date', align: 'left', type: 'date' },
            { key: 'expenseNo', label: 'Expense No', align: 'left', type: 'text' },
            { key: 'employee', label: 'Employee', align: 'left', type: 'text' },
            { key: 'workEntryNo', label: 'Work Entry No', align: 'left', type: 'text' },
            { key: 'category', label: 'Category', align: 'left', type: 'text' },
            { key: 'remarks', label: 'Remarks', align: 'left', type: 'text' },
            { key: 'expensePaise', label: 'Expense Amount', align: 'right', type: 'money' },
          ]),
          rows,
          totals,
          pending:
            ctx.filters.status && ctx.filters.status !== 'VERIFIED'
              ? null
              : {
                  pendingPaise: expensePending(allRows),
                },
          notes: statusInfo.notes,
        },
      );
    },
  },

  // ---------------------------------------------------------------------------
  // 7. Employee Expense Invoice
  // ---------------------------------------------------------------------------
  {
    key: 'employee-expense',
    title: 'Employee Expense Invoice',
    group: 'EXPENSE',
    requiredFilters: ['employeeId'],
    permissions: [],
    async build(ctx) {
      const allRows = await loadExpenses(ctx);
      const selectedRows = expenseStatus(allRows, ctx.filters.status);

      const employeeRow = selectedRows.find(
        (row) => first(row.employee)?.id === ctx.filters.employeeId,
      );

      const employee = first(employeeRow?.employee ?? null);

      const rows = selectedRows
        .filter(
          (row) => first(row.employee)?.id === ctx.filters.employeeId,
        )
        .map((row) => {
          const site = first(row.site);
          const workEntry = first(row.work_entry);

          return {
            date: row.expense_date,
            expenseNo: row.expense_no,
            site: site?.name ?? '',
            workEntryNo: workEntry?.entry_no ?? '',
            category: row.category,
            remarks: row.remarks,
            expensePaise: money(row.amount_paise),
          };
        })
        .sort((a, b) => a.date.localeCompare(b.date));

      const totals = rows.reduce(
        (sum, row) => ({
          expenses: sum.expenses + 1,
          expensePaise: sum.expensePaise + row.expensePaise,
        }),
        {
          expenses: 0,
          expensePaise: 0,
        },
      );

      const statusInfo = expenseOfficial(ctx.filters.status);

      return buildResult(
        { key: 'employee-expense', title: 'Employee Expense Invoice' },
        ctx,
        {
          official: statusInfo.official,
          subject: employeeSubject(employee),
          columns: expenseColumns([
            { key: 'date', label: 'Date', align: 'left', type: 'date' },
            { key: 'expenseNo', label: 'Expense No', align: 'left', type: 'text' },
            { key: 'site', label: 'Site', align: 'left', type: 'text' },
            { key: 'workEntryNo', label: 'Work Entry No', align: 'left', type: 'text' },
            { key: 'category', label: 'Category', align: 'left', type: 'text' },
            { key: 'remarks', label: 'Remarks', align: 'left', type: 'text' },
            { key: 'expensePaise', label: 'Expense Amount', align: 'right', type: 'money' },
          ]),
          rows,
          totals,
          pending:
            ctx.filters.status && ctx.filters.status !== 'VERIFIED'
              ? null
              : {
                  pendingPaise: expensePending(allRows),
                },
          notes: statusInfo.notes,
        },
      );
    },
  },

  // ---------------------------------------------------------------------------
  // 8. Overall Site Total Income Invoice
  // ---------------------------------------------------------------------------
  {
    key: 'overall-site-income',
    title: 'Overall Site Total Income Invoice',
    group: 'INCOME',
    requiredFilters: [],
    permissions: ['income_management'],
    async build(ctx) {
      const allRows = await loadIncome(ctx);
      const selectedRows = incomeStatus(allRows, ctx.filters.status);

      const grouped = new Map<
        string,
        {
          site: string;
          clientName: string;
          entries: number;
          receivedPaise: number;
          pendingIncomePaise: number;
        }
      >();

      for (const row of selectedRows) {
        const site = first(row.site);

        if (!site) continue;

        const current = grouped.get(row.site_id) ?? {
          site: site.name,
          clientName: site.client_name ?? '',
          entries: 0,
          receivedPaise: 0,
          pendingIncomePaise: 0,
        };

        current.entries += 1;
        current.receivedPaise += money(row.received_paise);

        if (
          row.status === 'PENDING' ||
          row.status === 'PARTIALLY_RECEIVED'
        ) {
          current.pendingIncomePaise += Math.max(
            0,
            money(row.amount_paise) - money(row.received_paise),
          );
        }

        grouped.set(row.site_id, current);
      }

      const rows = [...grouped.values()].sort((a, b) =>
        a.site.localeCompare(b.site),
      );

      const totals = rows.reduce(
        (sum, row) => ({
          entries: sum.entries + row.entries,
          receivedPaise: sum.receivedPaise + row.receivedPaise,
          pendingIncomePaise:
            sum.pendingIncomePaise + row.pendingIncomePaise,
        }),
        {
          entries: 0,
          receivedPaise: 0,
          pendingIncomePaise: 0,
        },
      );

      const statusInfo = incomeOfficial(ctx.filters.status);

      return buildResult(
        { key: 'overall-site-income', title: 'Overall Site Total Income Invoice' },
        ctx,
        {
          official: statusInfo.official,
          columns: expenseColumns([
            { key: 'site', label: 'Site', align: 'left', type: 'text' },
            { key: 'clientName', label: 'Client', align: 'left', type: 'text' },
            { key: 'entries', label: 'Entries', align: 'right', type: 'number' },
            { key: 'receivedPaise', label: 'Received Amount', align: 'right', type: 'money' },
            { key: 'pendingIncomePaise', label: 'Pending Income', align: 'right', type: 'money' },
          ]),
          rows,
          totals,
          pending:
            ctx.filters.status === 'CANCELLED'
              ? null
              : {
                  pendingIncomePaise: incomePending(allRows),
                },
          notes: statusInfo.notes,
        },
      );
    },
  },

  // ---------------------------------------------------------------------------
  // 9. Individual Site Income Invoice
  // ---------------------------------------------------------------------------
  {
    key: 'individual-site-income',
    title: 'Individual Site Income Invoice',
    group: 'INCOME',
    requiredFilters: ['siteId'],
    permissions: ['income_management'],
    async build(ctx) {
      const allRows = await loadIncome(ctx);
      const selectedRows = incomeStatus(allRows, ctx.filters.status);

      const siteRow = selectedRows.find(
        (row) => row.site_id === ctx.filters.siteId,
      );

      const site = first(siteRow?.site ?? null);

      const rows = selectedRows
        .filter((row) => row.site_id === ctx.filters.siteId)
        .map((row) => {
          const invoice = first(row.invoice);

          return {
            date: row.income_date,
            incomeNo: row.income_no,
            reference: row.reference,
            invoiceNo: invoice?.invoice_no ?? null,
            status: row.status,
            amountPaise: money(row.amount_paise),
            receivedPaise: money(row.received_paise),
          };
        })
        .sort((a, b) => a.date.localeCompare(b.date));

      const totals = rows.reduce(
        (sum, row) => ({
          entries: sum.entries + 1,
          amountPaise: sum.amountPaise + row.amountPaise,
          receivedPaise: sum.receivedPaise + row.receivedPaise,
        }),
        {
          entries: 0,
          amountPaise: 0,
          receivedPaise: 0,
        },
      );

      const statusInfo = incomeOfficial(ctx.filters.status);

      return buildResult(
        { key: 'individual-site-income', title: 'Individual Site Income Invoice' },
        ctx,
        {
          official: statusInfo.official,
          subject: siteSubject(site),
          columns: expenseColumns([
            { key: 'date', label: 'Date', align: 'left', type: 'date' },
            { key: 'incomeNo', label: 'Income No', align: 'left', type: 'text' },
            { key: 'reference', label: 'Reference', align: 'left', type: 'text' },
            { key: 'invoiceNo', label: 'Invoice No', align: 'left', type: 'text' },
            { key: 'status', label: 'Status', align: 'center', type: 'status' },
            { key: 'amountPaise', label: 'Amount', align: 'right', type: 'money' },
            { key: 'receivedPaise', label: 'Received Amount', align: 'right', type: 'money' },
          ]),
          rows,
          totals,
          pending:
            ctx.filters.status === 'CANCELLED'
              ? null
              : {
                  pendingIncomePaise: incomePending(allRows),
                },
          notes: statusInfo.notes,
        },
      );
    },
  },
];
