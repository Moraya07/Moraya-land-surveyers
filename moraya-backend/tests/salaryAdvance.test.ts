import { describe, expect, it } from 'vitest';

import { createSalary, getSalaries } from '../src/modules/salary/service';
import { salaryListQuerySchema } from '../src/modules/salary/schemas';
import { createAdvance, deleteAdvance, getMonthlyTotals } from '../src/modules/advances/service';
import {
  advanceListQuerySchema,
  createAdvanceBodySchema,
} from '../src/modules/advances/schemas';
import { getLatestWorkerSalary } from '../src/modules/dashboard/repo';
import { reportRegistry } from './helpers/reports';
import type { AuthContext } from '../src/types/env';
import { createFakeDb, type FakeCall } from './helpers/fakeDb';

const EMP = '11111111-1111-4111-8111-111111111111';
const auth = { employeeId: 'admin', name: 'Admin' } as AuthContext;
const employee = { id: EMP, name: 'Asha', employee_code: 'EMP-001', designation: 'Surveyor' };

const salaryRow = (amount: number, month = '2026-03', status = 'PENDING') => ({
  id: `s-${amount}`, employee_id: EMP, period_month: month, amount_paise: amount,
  paid_amount_paise: 0, credited_date: null, status, remarks: null,
  cancel_reason: null, created_at: '2026-03-01T00:00:00Z', employee,
});
const advanceRow = (amount: number, date = '2026-03-10') => ({
  id: `a-${amount}`, employee_id: EMP, advance_date: date, amount_paise: amount,
  note: 'early', created_at: '2026-03-10T00:00:00Z', employee,
});

function db(salary: unknown[] = [], advances: unknown[] = []) {
  return createFakeDb((call: FakeCall) => {
    if (call.table === 'employees') return { data: employee };
    if (call.table === 'salary_records') {
      if (call.op === 'insert') return { data: salaryRow(500) };
      return { data: salary, count: salary.length };
    }
    if (call.table === 'salary_advances') {
      if (call.op === 'insert') return { data: advanceRow(900) };
      return { data: call.single ? advances[0] : advances, count: advances.length };
    }
    return {};
  });
}

describe('salary: many entries per month', () => {
  it('saves a second entry for the same month without a duplicate check', async () => {
    const fake = db([salaryRow(500)]);
    const input = { employeeId: EMP, periodMonth: '2026-03', amountPaise: 500, status: 'PENDING' as const };
    await createSalary(fake.db, auth, input);
    await createSalary(fake.db, auth, input);
    const salaryCalls = fake.calls.filter((c) => c.table === 'salary_records');
    expect(salaryCalls.map((c) => c.op)).toEqual(['insert', 'insert']);
  });

  it('never reads advances in the salary list or its totals', async () => {
    const fake = db([salaryRow(500), salaryRow(700)], [advanceRow(900)]);
    const result = await getSalaries(fake.db, salaryListQuerySchema.parse({}));
    expect(result.totals.amountPaise).toBe(1200);
    expect(fake.calls.some((c) => c.table === 'salary_advances')).toBe(false);
  });
});

describe('advance', () => {
  it('is stored only in its own table', async () => {
    const fake = db();
    await createAdvance(fake.db, auth, { employeeId: EMP, amountPaise: 900, date: '2026-03-10' });
    const writes = fake.calls.filter((c) => c.op === 'insert').map((c) => c.table);
    expect(writes).toEqual(['salary_advances', 'audit_logs']);
  });

  it('rejects a zero amount and a future date', async () => {
    expect(createAdvanceBodySchema.safeParse({ employeeId: EMP, amountPaise: 0, date: '2026-03-10' }).success).toBe(false);
    await expect(
      createAdvance(db().db, auth, { employeeId: EMP, amountPaise: 900, date: '2999-01-01' }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('is soft deleted', async () => {
    const fake = db([], [advanceRow(900)]);
    await deleteAdvance(fake.db, auth, 'a-900');
    const calls = fake.calls.filter((c) => c.table === 'salary_advances');
    expect(calls.some((c) => c.op === 'delete')).toBe(false);
    expect(calls.find((c) => c.op === 'update')?.payload).toHaveProperty('deleted_at');
  });
});

describe('separate totals', () => {
  it('groups per employee and month without adding advance to salary', async () => {
    const fake = db(
      [salaryRow(500), salaryRow(700)],
      [advanceRow(900), advanceRow(100, '2026-02-05')],
    );
    const result = await getMonthlyTotals(fake.db, advanceListQuerySchema.parse({}));
    expect(result.rows.map((r) => [r.month, r.salaryTotalPaise, r.advanceTotalPaise])).toEqual([
      ['2026-03', 1200, 900],
      ['2026-02', 0, 100],
    ]);
  });

  it('adds up all entries of the latest month on the worker dashboard', async () => {
    const fake = db([salaryRow(500, '2026-03', 'PAID'), salaryRow(700), salaryRow(100, '2026-02')]);
    expect(await getLatestWorkerSalary(fake.db, EMP)).toEqual({
      period_month: '2026-03', amount_paise: 1200, status: 'PARTIALLY_PAID',
    });
  });

  it.each([
    ['individual-employee-salary', 'amountPaise'],
    ['overall-salary', 'amountPaise'],
    ['employee-salary-expense-summary', 'salaryAmountPaise'],
  ])('report %s keeps salary and advance in separate columns', async (key, salaryKey) => {
    const fake = db([salaryRow(500), salaryRow(700)], [advanceRow(900)]);
    const report = reportRegistry(key);
    const result = await report.build({
      db: fake.db,
      auth,
      now: new Date('2026-03-31T00:00:00Z'),
      filters: { period: 'custom', from: '2026-03-01', to: '2026-03-31', label: 'Mar 2026', employeeId: EMP },
    } as never);
    expect(result.totals[salaryKey]).toBe(1200);
    expect(result.totals.advancePaise).toBe(900);
    if (key === 'overall-salary') expect(result.totals.months).toBe(1);
  });
});
