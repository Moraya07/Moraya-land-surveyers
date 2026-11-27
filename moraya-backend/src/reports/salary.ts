
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SalaryStatus, VerificationStatus } from '../types/env';
import { AppError, fromSupabaseError } from '../lib/errors';
import {
  buildResult,
  fetchRows,
  type ReportColumn,
  type ReportContext,
  type ReportDefinition,
  type ReportResult,
} from './core';

interface EmployeeRow {
  id: string;
  name: string;
  employee_code: string;
  designation: string;
}

interface SalaryRow {
  id: string;
  employee_id: string;
  period_month: string;
  amount_paise: number;
  paid_amount_paise: number;
  credited_date: string | null;
  status: SalaryStatus;
  remarks: string | null;
  employee: EmployeeRow | EmployeeRow[] | null;
}

interface ExpenseRow {
  id: string;
  expense_date: string;
  amount_paise: number;
  status: VerificationStatus;
  employee_id: string;
}

interface EmployeeSubject {
  employeeName: string;
  employeeCode: string;
  designation: string;
}

const SALARY_SELECT =
  'id,employee_id,period_month,amount_paise,paid_amount_paise,credited_date,status,remarks,employee:employees!employee_id!inner(id,name,employee_code,designation)';

const SALARY_STATUSES: SalaryStatus[] = [
  'PENDING',
  'PAID',
  'PARTIALLY_PAID',
  'CANCELLED',
];

const SALARY_COLUMNS: ReportColumn[] = [
  { key: 'period', label: 'Period', align: 'left', type: 'text' },
  { key: 'status', label: 'Status', align: 'center', type: 'status' },
  { key: 'amountPaise', label: 'Salary Amount', align: 'right', type: 'money' },
  { key: 'paidAmountPaise', label: 'Paid Amount', align: 'right', type: 'money' },
  { key: 'pendingPaise', label: 'Pending Amount', align: 'right', type: 'money' },
  { key: 'creditedDate', label: 'Credited Date', align: 'left', type: 'date' },
  { key: 'remarks', label: 'Remarks', align: 'left', type: 'text' },
];

const OVERALL_SALARY_COLUMNS: ReportColumn[] = [
  { key: 'employee', label: 'Employee', align: 'left', type: 'text' },
  { key: 'employeeCode', label: 'Employee Code', align: 'left', type: 'text' },
  { key: 'designation', label: 'Designation', align: 'left', type: 'text' },
  { key: 'months', label: 'Months', align: 'right', type: 'number' },
  { key: 'amountPaise', label: 'Salary Amount', align: 'right', type: 'money' },
  { key: 'paidAmountPaise', label: 'Paid Amount', align: 'right', type: 'money' },
  { key: 'pendingPaise', label: 'Pending Amount', align: 'right', type: 'money' },
];

const SALARY_EXPENSE_COLUMNS: ReportColumn[] = [
  { key: 'period', label: 'Period', align: 'left', type: 'text' },
  { key: 'salaryAmountPaise', label: 'Salary Amount', align: 'right', type: 'money' },
  { key: 'salaryPaidPaise', label: 'Salary Paid', align: 'right', type: 'money' },
  { key: 'verifiedExpensePaise', label: 'Verified Expense', align: 'right', type: 'money' },
  { key: 'pendingExpensePaise', label: 'Pending Expense', align: 'right', type: 'money' },
];

function firstRelation<T>(
  value: T | T[] | null | undefined,
): T | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

function employeeFromSalary(row: SalaryRow): EmployeeRow {
  const employee = firstRelation(row.employee);

  if (!employee) {
    throw AppError.internal();
  }

  return employee;
}

function employeeSubject(employee: EmployeeRow): EmployeeSubject {
  return {
    employeeName: employee.name,
    employeeCode: employee.employee_code,
    designation: employee.designation,
  };
}

async function getEmployee(
  db: SupabaseClient,
  employeeId: string,
): Promise<EmployeeRow> {
  const { data, error } = await db
    .from('employees')
    .select('id,name,employee_code,designation')
    .eq('id', employeeId)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    throw AppError.notFound('Employee');
  }

  return data as EmployeeRow;
}

function monthStart(from: string): string {
  return from.slice(0, 7);
}

function monthEnd(to: string): string {
  return to.slice(0, 7);
}

function monthIndex(month: string): number {
  const [yearText, monthText] = month.split('-');
  const year = Number(yearText);
  const monthNumber = Number(monthText);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(monthNumber) ||
    monthNumber < 1 ||
    monthNumber > 12
  ) {
    throw AppError.internal();
  }

  return year * 12 + monthNumber - 1;
}

function monthsBetween(fromMonth: string, toMonth: string): string[] {
  const start = monthIndex(fromMonth);
  const end = monthIndex(toMonth);

  if (end < start) {
    throw AppError.internal();
  }

  const months: string[] = [];

  for (let current = start; current <= end; current += 1) {
    const year = Math.floor(current / 12);
    const month = (current % 12) + 1;

    months.push(
      `${year}-${String(month).padStart(2, '0')}`,
    );
  }

  return months;
}

function isSalaryStatus(value: string): value is SalaryStatus {
  return SALARY_STATUSES.includes(value as SalaryStatus);
}

function applySalaryStatusFilter<T extends {
  eq: (column: string, value: string) => T;
  neq: (column: string, value: string) => T;
}>(
  query: T,
  status: string | undefined,
): T {
  if (status && isSalaryStatus(status)) {
    return query.eq('status', status);
  }

  return query.neq('status', 'CANCELLED');
}

function salaryPending(row: SalaryRow): number {
  if (row.status === 'CANCELLED') {
    return 0;
  }

  return Number(row.amount_paise) - Number(row.paid_amount_paise);
}

function sumSalary(rows: SalaryRow[]): {
  amountPaise: number;
  paidAmountPaise: number;
  pendingPaise: number;
} {
  return rows.reduce(
    (totals, row) => {
      if (row.status === 'CANCELLED') {
        return totals;
      }

      totals.amountPaise += Number(row.amount_paise);
      totals.paidAmountPaise += Number(row.paid_amount_paise);
      totals.pendingPaise += salaryPending(row);

      return totals;
    },
    {
      amountPaise: 0,
      paidAmountPaise: 0,
      pendingPaise: 0,
    },
  );
}

async function fetchSalaryRows(
  db: SupabaseClient,
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  configure: (query: any) => any,
  orderColumn = 'period_month',
): Promise<SalaryRow[]> {
  return fetchRows<SalaryRow>(async (from, to) => {
    const query = configure(
      db
        .from('salary_records')
        .select(SALARY_SELECT),
    )
      .order(orderColumn, { ascending: true })
      .order('created_at', { ascending: true })
      .range(from, to);

    const result = await query;

    return {
      data: result.data as SalaryRow[] | null,
      error: result.error,
    };
  });
}

function salaryStatusParts(
  filters: ReportContext['filters'],
): {
  official: boolean;
  notes: string[];
} {
  if (filters.status === 'CANCELLED') {
    return {
      official: false,
      notes: ['Not official: showing CANCELLED salary records.'],
    };
  }

  return {
    official: true,
    notes: [],
  };
}

function buildSalaryPending(
  rows: SalaryRow[],
): Record<string, number> {
  return {
    salaryPendingPaise: sumSalary(rows).pendingPaise,
  };
}

/**
 * Report 10:
 * Individual Employee Salary Invoice
 */
async function buildIndividualEmployeeSalary(
  ctx: ReportContext,
): Promise<ReportResult> {
  const employeeId = ctx.filters.employeeId;

  if (!employeeId) {
    throw AppError.validation({
      employeeId: ['Select an employee.'],
    });
  }

  const fromMonth = monthStart(ctx.filters.from);
  const toMonth = monthEnd(ctx.filters.to);

  const [employee, rows] = await Promise.all([
    getEmployee(ctx.db, employeeId),
    fetchSalaryRows(
      ctx.db,
      (query) => {
        let configured = query
          .eq('employee_id', employeeId)
          .gte('period_month', fromMonth)
          .lte('period_month', toMonth);

        configured = applySalaryStatusFilter(
          configured,
          ctx.filters.status,
        );

        return configured;
      },
    ),
  ]);

  const totals = sumSalary(rows);

  const resultRows = rows.map((row) => ({
    period: row.period_month,
    status: row.status,
    amountPaise: Number(row.amount_paise),
    paidAmountPaise: Number(row.paid_amount_paise),
    pendingPaise: salaryPending(row),
    creditedDate: row.credited_date,
    remarks: row.remarks,
  }));

  const statusParts = salaryStatusParts(ctx.filters);

  return buildResult(
    {
      key: 'individual-employee-salary',
      title: 'Individual Employee Salary Invoice',
    },
    ctx,
    {
      official: statusParts.official,
      subject: employeeSubject(employee),
      columns: SALARY_COLUMNS,
      rows: resultRows,
      totals: {
        amountPaise: totals.amountPaise,
        paidAmountPaise: totals.paidAmountPaise,
        pendingPaise: totals.pendingPaise,
      },
      pending: buildSalaryPending(rows),
      notes: statusParts.notes,
    },
  );
}

/**
 * Report 11:
 * Overall Salary Invoice
 */
async function buildOverallSalary(
  ctx: ReportContext,
): Promise<ReportResult> {
  const fromMonth = monthStart(ctx.filters.from);
  const toMonth = monthEnd(ctx.filters.to);

  const rows = await fetchSalaryRows(
    ctx.db,
    (query) => {
      let configured = query
        .gte('period_month', fromMonth)
        .lte('period_month', toMonth);

      if (ctx.filters.employeeId) {
        configured = configured.eq(
          'employee_id',
          ctx.filters.employeeId,
        );
      }

      if (ctx.filters.designation) {
        configured = configured.eq(
          'employee.designation',
          ctx.filters.designation,
        );
      }

      configured = applySalaryStatusFilter(
        configured,
        ctx.filters.status,
      );

      return configured;
    },
  );

  const grouped = new Map<
    string,
    {
      employee: EmployeeRow;
      months: number;
      amountPaise: number;
      paidAmountPaise: number;
      pendingPaise: number;
    }
  >();

  for (const row of rows) {
    const employee = employeeFromSalary(row);
    const existing = grouped.get(employee.id);

    const group = existing ?? {
      employee,
      months: 0,
      amountPaise: 0,
      paidAmountPaise: 0,
      pendingPaise: 0,
    };

    group.months += 1;

    if (row.status !== 'CANCELLED') {
      group.amountPaise += Number(row.amount_paise);
      group.paidAmountPaise += Number(row.paid_amount_paise);
      group.pendingPaise += salaryPending(row);
    }

    grouped.set(employee.id, group);
  }

  const groupedRows = [...grouped.values()].sort(
    (a, b) =>
      a.employee.name.localeCompare(b.employee.name),
  );

  const resultRows = groupedRows.map((group) => ({
    employee: group.employee.name,
    employeeCode: group.employee.employee_code,
    designation: group.employee.designation,
    months: group.months,
    amountPaise: group.amountPaise,
    paidAmountPaise: group.paidAmountPaise,
    pendingPaise: group.pendingPaise,
  }));

  const totals = resultRows.reduce(
    (accumulator, row) => ({
      months: accumulator.months + row.months,
      amountPaise: accumulator.amountPaise + row.amountPaise,
      paidAmountPaise:
        accumulator.paidAmountPaise + row.paidAmountPaise,
      pendingPaise:
        accumulator.pendingPaise + row.pendingPaise,
    }),
    {
      months: 0,
      amountPaise: 0,
      paidAmountPaise: 0,
      pendingPaise: 0,
    },
  );

  const statusParts = salaryStatusParts(ctx.filters);

  return buildResult(
    {
      key: 'overall-salary',
      title: 'Overall Salary Invoice',
    },
    ctx,
    {
      official: statusParts.official,
      columns: OVERALL_SALARY_COLUMNS,
      rows: resultRows,
      totals,
      pending: buildSalaryPending(rows),
      notes: statusParts.notes,
    },
  );
}

/**
 * Report 12:
 * Employee Salary + Expense Summary
 */
async function buildEmployeeSalaryExpenseSummary(
  ctx: ReportContext,
): Promise<ReportResult> {
  const employeeId = ctx.filters.employeeId;

  if (!employeeId) {
    throw AppError.validation({
      employeeId: ['Select an employee.'],
    });
  }

  const fromMonth = monthStart(ctx.filters.from);
  const toMonth = monthEnd(ctx.filters.to);
  const months = monthsBetween(fromMonth, toMonth);

  if (months.length > 36) {
    throw new AppError(
      'VALIDATION_ERROR',
      422,
      'Choose a range of 36 months or less.',
    );
  }

  const [employee, salaryRows, expenseRows] = await Promise.all([
    getEmployee(ctx.db, employeeId),

    fetchRows<SalaryRow>(async (from, to) => {
      const result = await ctx.db
        .from('salary_records')
        .select(SALARY_SELECT)
        .eq('employee_id', employeeId)
        .gte('period_month', fromMonth)
        .lte('period_month', toMonth)
        .neq('status', 'CANCELLED')
        .order('period_month', { ascending: true })
        .range(from, to);

      return {
        data: result.data as SalaryRow[] | null,
        error: result.error,
      };
    }),

    fetchRows<ExpenseRow>(async (from, to) => {
      const result = await ctx.db
        .from('expenses')
        .select('id,employee_id,expense_date,amount_paise,status')
        .eq('employee_id', employeeId)
        .gte('expense_date', ctx.filters.from)
        .lte('expense_date', ctx.filters.to)
        .in('status', [
          'VERIFIED',
          'PENDING_VERIFICATION',
          'CHANGES_REQUESTED',
        ])
        .order('expense_date', { ascending: true })
        .range(from, to);

      return {
        data: result.data as ExpenseRow[] | null,
        error: result.error,
      };
    }),
  ]);

  const salaryByMonth = new Map<
    string,
    { amountPaise: number; paidPaise: number }
  >();

  for (const row of salaryRows) {
    const existing = salaryByMonth.get(row.period_month) ?? {
      amountPaise: 0,
      paidPaise: 0,
    };

    existing.amountPaise += Number(row.amount_paise);
    existing.paidPaise += Number(row.paid_amount_paise);

    salaryByMonth.set(row.period_month, existing);
  }

  const expensesByMonth = new Map<
    string,
    { verifiedPaise: number; pendingPaise: number }
  >();

  for (const expense of expenseRows) {
    const month = expense.expense_date.slice(0, 7);

    const existing = expensesByMonth.get(month) ?? {
      verifiedPaise: 0,
      pendingPaise: 0,
    };

    const amount = Number(expense.amount_paise);

    if (expense.status === 'VERIFIED') {
      existing.verifiedPaise += amount;
    } else if (
      expense.status === 'PENDING_VERIFICATION' ||
      expense.status === 'CHANGES_REQUESTED'
    ) {
      existing.pendingPaise += amount;
    }

    expensesByMonth.set(month, existing);
  }

  const resultRows = months.map((period) => {
    const salary = salaryByMonth.get(period);
    const expenses = expensesByMonth.get(period);

    return {
      period,
      salaryAmountPaise: salary?.amountPaise ?? 0,
      salaryPaidPaise: salary?.paidPaise ?? 0,
      verifiedExpensePaise: expenses?.verifiedPaise ?? 0,
      pendingExpensePaise: expenses?.pendingPaise ?? 0,
    };
  });

  const totals = resultRows.reduce(
    (accumulator, row) => ({
      salaryAmountPaise:
        accumulator.salaryAmountPaise + row.salaryAmountPaise,
      salaryPaidPaise:
        accumulator.salaryPaidPaise + row.salaryPaidPaise,
      verifiedExpensePaise:
        accumulator.verifiedExpensePaise +
        row.verifiedExpensePaise,
      pendingExpensePaise:
        accumulator.pendingExpensePaise +
        row.pendingExpensePaise,
    }),
    {
      salaryAmountPaise: 0,
      salaryPaidPaise: 0,
      verifiedExpensePaise: 0,
      pendingExpensePaise: 0,
    },
  );

  return buildResult(
    {
      key: 'employee-salary-expense-summary',
      title: 'Employee Salary + Expense Summary',
    },
    ctx,
    {
      official: true,
      subject: employeeSubject(employee),
      columns: SALARY_EXPENSE_COLUMNS,
      rows: resultRows,
      totals,
      pending: {
        pendingExpensePaise: totals.pendingExpensePaise,
      },
    },
  );
}

export const salaryReports: ReportDefinition[] = [
  {
    key: 'individual-employee-salary',
    title: 'Individual Employee Salary Invoice',
    group: 'SALARY',
    requiredFilters: ['employeeId'],
    permissions: ['salary_management'],
    build: buildIndividualEmployeeSalary,
  },
  {
    key: 'overall-salary',
    title: 'Overall Salary Invoice',
    group: 'SALARY',
    requiredFilters: [],
    permissions: ['salary_management'],
    build: buildOverallSalary,
  },
  {
    key: 'employee-salary-expense-summary',
    title: 'Employee Salary + Expense Summary',
    group: 'SALARY',
    requiredFilters: ['employeeId'],
    permissions: ['salary_management'],
    build: buildEmployeeSalaryExpenseSummary,
  },
];
