import { describe, expect, it } from 'vitest';

import { getSalaries } from '../src/modules/salary/service';
import { salaryListQuerySchema } from '../src/modules/salary/schemas';
import {
  buildSalarySummary,
  pickSummaryMonth,
  type SummaryRow,
} from '../src/modules/salary/summary';
import { getMonthlyTotals, payingBalance } from '../src/modules/advances/service';
import { advanceListQuerySchema } from '../src/modules/advances/schemas';
import { columnLabel, summaryLabel } from '../src/export/reportFormat';
import { reportRegistry } from './helpers/reports';
import { createFakeDb, type FakeCall } from './helpers/fakeDb';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const asha = { id: A, name: 'Asha', employee_code: 'EMP-001', designation: 'Surveyor' };
const ravi = { id: B, name: 'Ravi', employee_code: 'EMP-002', designation: 'Helper' };

const salaryRow = (employee: typeof asha, amount: number, month: string, paid = 0) => ({
  id: `s-${employee.id}-${month}-${amount}`, employee_id: employee.id, period_month: month,
  amount_paise: amount, paid_amount_paise: paid, credited_date: null,
  status: paid === 0 ? 'PENDING' : paid >= amount ? 'PAID' : 'PARTIALLY_PAID',
  remarks: null, cancel_reason: null, created_at: '2026-03-01T00:00:00Z', employee,
});
const advanceRow = (employee: typeof asha, amount: number, date: string) => ({
  id: `a-${employee.id}-${date}`, employee_id: employee.id, advance_date: date,
  amount_paise: amount, note: null, created_at: `${date}T00:00:00Z`, employee,
});

function db(salary: unknown[] = [], advances: unknown[] = []) {
  return createFakeDb((call: FakeCall) => {
    if (call.table === 'salary_records') return { data: salary, count: salary.length };
    if (call.table === 'salary_advances') return { data: advances, count: advances.length };
    return {};
  });
}

describe('paying balance maths', () => {
  it('is salary total minus advance total', () => {
    expect(payingBalance(50000, 20000)).toBe(30000);
  });

  it('is negative when the advance is more than the salary', () => {
    expect(payingBalance(10000, 25000)).toBe(-15000);
  });

  it('is the full salary when there is no advance', () => {
    expect(payingBalance(40000, 0)).toBe(40000);
  });

  it('is minus the advance when there is no salary', () => {
    expect(payingBalance(0, 9000)).toBe(-9000);
  });
});

describe('monthly totals: Salary Total, Advance Total, Paying Balance', () => {
  it('returns the balance for each employee and month', async () => {
    const fake = db(
      [salaryRow(asha, 50000, '2026-03'), salaryRow(ravi, 30000, '2026-03')],
      [advanceRow(asha, 20000, '2026-03-10'), advanceRow(ravi, 45000, '2026-03-12')],
    );
    const result = await getMonthlyTotals(fake.db, advanceListQuerySchema.parse({}));

    const byName = Object.fromEntries(result.rows.map((r) => [r.employee.name, r]));
    expect(byName.Asha).toMatchObject({ salaryTotalPaise: 50000, advanceTotalPaise: 20000, payingBalancePaise: 30000 });
    expect(byName.Ravi).toMatchObject({ salaryTotalPaise: 30000, advanceTotalPaise: 45000, payingBalancePaise: -15000 });
  });

  it('handles an employee with no advance and an employee with no salary', async () => {
    const fake = db([salaryRow(asha, 50000, '2026-03')], [advanceRow(ravi, 9000, '2026-03-05')]);
    const result = await getMonthlyTotals(fake.db, advanceListQuerySchema.parse({}));

    const byName = Object.fromEntries(result.rows.map((r) => [r.employee.name, r]));
    expect(byName.Asha).toMatchObject({ advanceTotalPaise: 0, payingBalancePaise: 50000 });
    expect(byName.Ravi).toMatchObject({ salaryTotalPaise: 0, payingBalancePaise: -9000 });
  });

  it('totals cover every matching row, not only the page returned', async () => {
    const fake = db(
      [salaryRow(asha, 50000, '2026-03'), salaryRow(ravi, 30000, '2026-03')],
      [advanceRow(asha, 20000, '2026-03-10')],
    );
    const result = await getMonthlyTotals(
      fake.db,
      advanceListQuerySchema.parse({ pageSize: 1 }),
    );

    expect(result.rows).toHaveLength(1);
    expect(result.total).toBe(2);
    expect(result.totals).toEqual({
      salaryTotalPaise: 80000,
      advanceTotalPaise: 20000,
      payingBalancePaise: 60000,
    });
  });

  it('keeps salary and advance stored apart: the grand balance is derived', async () => {
    const fake = db([salaryRow(asha, 10000, '2026-03')], [advanceRow(asha, 25000, '2026-03-10')]);
    const result = await getMonthlyTotals(fake.db, advanceListQuerySchema.parse({}));
    expect(result.totals.payingBalancePaise).toBe(
      result.totals.salaryTotalPaise - result.totals.advanceTotalPaise,
    );
    expect(fake.calls.filter((c) => c.op !== 'select')).toEqual([]);
  });
});

const rows: SummaryRow[] = [
  { period_month: '2026-01', amount_paise: 100000, paid_amount_paise: 100000 },
  { period_month: '2026-02', amount_paise: 100000, paid_amount_paise: 40000 },
  { period_month: '2026-03', amount_paise: 120000, paid_amount_paise: 0 },
  { period_month: '2026-03', amount_paise: 30000, paid_amount_paise: 10000 },
];

describe('salary summary cards: Overall and Monthly', () => {
  it('overall equals the sum of all months and pending is total minus paid', () => {
    const { overall } = buildSalarySummary(rows, { periodMonth: '2026-03' }, '2026-12');
    expect(overall).toEqual({ totalPaise: 350000, paidPaise: 150000, pendingPaise: 200000 });
  });

  it('monthly counts only the chosen month, with every entry of that month', () => {
    const { month } = buildSalarySummary(rows, { periodMonth: '2026-03' }, '2026-12');
    expect(month).toEqual({
      month: '2026-03', totalPaise: 150000, paidPaise: 10000, pendingPaise: 140000,
    });
  });

  it('changing the month changes only the monthly number', () => {
    const march = buildSalarySummary(rows, { periodMonth: '2026-03' }, '2026-12');
    const feb = buildSalarySummary(rows, { periodMonth: '2026-02' }, '2026-12');
    expect(feb.overall).toEqual(march.overall);
    expect(feb.month).toEqual({
      month: '2026-02', totalPaise: 100000, paidPaise: 40000, pendingPaise: 60000,
    });
  });

  it('uses the last month of a From/To range', () => {
    const summary = buildSalarySummary(rows, { fromMonth: '2026-01', toMonth: '2026-02' }, '2026-12');
    expect(summary.month.month).toBe('2026-02');
    expect(summary.month.totalPaise).toBe(100000);
    // The range does not limit the overall figure.
    expect(summary.overall.totalPaise).toBe(350000);
  });

  it('uses the latest month with a record when no month is chosen', () => {
    expect(pickSummaryMonth({}, rows, '2026-12')).toBe('2026-03');
    expect(pickSummaryMonth({ fromMonth: '2026-04' }, rows, '2026-12')).toBe('2026-12');
    expect(buildSalarySummary([], {}, '2026-12').month).toEqual({
      month: '2026-12', totalPaise: 0, paidPaise: 0, pendingPaise: 0,
    });
  });

  it('is returned by the salary list in one call, without reading advances', async () => {
    const fake = db(rows.map((r) => ({ ...salaryRow(asha, r.amount_paise, r.period_month, r.paid_amount_paise) })));
    const result = await getSalaries(
      fake.db,
      salaryListQuerySchema.parse({ fromMonth: '2026-01', toMonth: '2026-02' }),
    );

    expect(result.summary.overall.totalPaise).toBe(350000);
    expect(result.summary.month.month).toBe('2026-02');
    expect(fake.calls.some((c) => c.table === 'salary_advances')).toBe(false);

    // The cards read without a month filter, so the overall figure sees every month.
    const summaryRead = fake.calls.filter(
      (c) => c.table === 'salary_records' && c.filters.some(([m, col]) => m === 'order' && col === 'id')
        // The paged list also ends its ordering with id; it is not the card read.
        && !c.filters.some(([m, col]) => m === 'order' && col === 'created_at'),
    );
    expect(summaryRead.length).toBeGreaterThan(0);
    for (const call of summaryRead) {
      expect(call.filters.some(([m, col]) => (m === 'gte' || m === 'lte' || m === 'eq') && col === 'period_month')).toBe(false);
    }
  });
});

describe('salary and advance reports show the paying balance', () => {
  const filters = { period: 'custom', from: '2026-03-01', to: '2026-03-31', label: 'Mar 2026' };
  const build = (key: string, extra: Record<string, unknown>, fake: ReturnType<typeof db>) =>
    reportRegistry(key).build({
      db: fake.db,
      auth: { employeeId: 'admin', name: 'Admin' },
      now: new Date('2026-03-31T00:00:00Z'),
      filters: { ...filters, ...extra },
    } as never);

  it('overall salary: balance per employee and in the totals, negative kept', async () => {
    const fake = db(
      [salaryRow(asha, 50000, '2026-03'), salaryRow(ravi, 10000, '2026-03')],
      [advanceRow(asha, 20000, '2026-03-10'), advanceRow(ravi, 25000, '2026-03-12')],
    );
    const result = await build('overall-salary', {}, fake);

    expect(result.columns.map((c) => c.key).slice(-2)).toEqual(['advancePaise', 'payingBalancePaise']);
    const byName = Object.fromEntries(result.rows.map((r) => [r.employee, r]));
    expect(byName.Asha?.payingBalancePaise).toBe(30000);
    expect(byName.Ravi?.payingBalancePaise).toBe(-15000);
    expect(result.totals.payingBalancePaise).toBe(15000);
    expect(result.totals.payingBalancePaise).toBe((result.totals.amountPaise ?? 0) - (result.totals.advancePaise ?? 0));
  });

  it('individual salary: balance is in the totals', async () => {
    const fake = createFakeDb((call: FakeCall) => {
      if (call.table === 'employees') return { data: asha };
      if (call.table === 'salary_records') return { data: [salaryRow(asha, 50000, '2026-03')] };
      if (call.table === 'salary_advances') return { data: [advanceRow(asha, 20000, '2026-03-10')] };
      return { data: [] };
    });
    const result = await build('individual-employee-salary', { employeeId: A }, fake);
    expect(result.totals.payingBalancePaise).toBe(30000);
  });

  it('salary + expense summary: balance per month and in the totals', async () => {
    const fake = createFakeDb((call: FakeCall) => {
      if (call.table === 'employees') return { data: asha };
      if (call.table === 'salary_records') return { data: [salaryRow(asha, 50000, '2026-03')] };
      if (call.table === 'salary_advances') return { data: [advanceRow(asha, 70000, '2026-03-10')] };
      return { data: [] };
    });
    const result = await build('employee-salary-expense-summary', { employeeId: A }, fake);
    expect(result.rows[0]?.payingBalancePaise).toBe(-20000);
    expect(result.totals.payingBalancePaise).toBe(-20000);
  });

  it('has a readable label in the PDF and Excel exports', () => {
    expect(columnLabel({ key: 'payingBalancePaise', label: 'x', align: 'right', type: 'money' })).toBe('Paying balance');
    expect(summaryLabel('payingBalancePaise')).toBe('Paying balance');
  });
});
