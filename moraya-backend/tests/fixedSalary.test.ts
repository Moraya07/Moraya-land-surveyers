import { describe, expect, it } from 'vitest';

import {
  ensureSalaryRecords,
  planSalaryRecords,
  setFixedSalary,
  FIXED_SALARY_REMOVED,
  type FixedSalaryEmployee,
} from '../src/modules/salary/fixedSalary';
import { fixedSalaryBodySchema } from '../src/modules/salary/schemas';
import type { AuthContext } from '../src/types/env';
import { createFakeDb, type FakeCall } from './helpers/fakeDb';

const auth = { employeeId: 'admin', name: 'Admin' } as AuthContext;
const now = new Date('2026-04-15T06:00:00Z');

/** A small stateful stand-in, so repeated calls see what earlier calls wrote. */
function world(overrides: Partial<FixedSalaryEmployee & { status: string }> = {}) {
  const employee = {
    id: 'e1',
    name: 'Asha',
    status: 'ACTIVE',
    date_of_joining: '2020-01-10',
    monthly_salary_paise: 1000,
    salary_from_month: '2026-03' as string | null,
    ...overrides,
  };
  const records: Record<string, unknown>[] = [];
  const add = (period_month: string, extra: Record<string, unknown> = {}) =>
    records.push({
      id: `r${records.length}`,
      employee_id: 'e1',
      period_month,
      amount_paise: 1000,
      paid_amount_paise: 0,
      status: 'PENDING',
      is_auto: true,
      cancel_reason: null,
      ...extra,
    });

  const matches = (row: Record<string, unknown>, call: FakeCall) =>
    call.filters.every(([method, column, value]) => {
      const cell = row[column as string] as string | number;
      if (method === 'eq') return cell === value;
      if (method === 'gt') return (cell as number) > (value as number);
      if (method === 'gte') return cell >= (value as string);
      return true;
    });

  const fake = createFakeDb((call) => {
    if (call.table === 'employees') {
      if (call.op === 'update') {
        if (matches(employee, call)) Object.assign(employee, call.payload);
        return {};
      }
      const found = matches(employee, call) ? [employee] : [];
      return { data: call.single ? found[0] ?? null : found };
    }
    if (call.table === 'salary_records') {
      if (call.op === 'insert') {
        const rows = call.payload as Record<string, unknown>[];
        const made = rows.map((row) => {
          add(row.period_month as string, row);
          return records[records.length - 1];
        });
        return { data: made };
      }
      if (call.op === 'update') {
        records.filter((r) => matches(r, call)).forEach((r) => Object.assign(r, call.payload));
        return {};
      }
      return { data: records.filter((r) => matches(r, call)) };
    }
    return {};
  });

  const summary = () =>
    records.map((r) => [r.period_month, r.amount_paise, r.status]).sort();

  return { ...fake, employee, records, add, summary };
}

describe('fixed salary: monthly repeat', () => {
  it('creates each missing month once, however often it is called', async () => {
    const w = world();
    expect(await ensureSalaryRecords(w.db, { now })).toBe(2);
    expect(await ensureSalaryRecords(w.db, { now })).toBe(0);
    expect(w.summary()).toEqual([
      ['2026-03', 1000, 'PENDING'],
      ['2026-04', 1000, 'PENDING'],
    ]);
  });

  it('repeats in the next month', async () => {
    const w = world();
    await ensureSalaryRecords(w.db, { now });
    expect(await ensureSalaryRecords(w.db, { now: new Date('2026-05-02T06:00:00Z') })).toBe(1);
    expect(w.records).toHaveLength(3);
  });

  it('never creates a month after the current one', async () => {
    const w = world();
    await ensureSalaryRecords(w.db, { now, upToMonth: '2027-01' });
    expect(w.records.map((r) => r.period_month)).not.toContain('2026-05');
  });

  it('skips a month that already has a manual or cancelled record', async () => {
    const w = world();
    w.add('2026-03', { is_auto: false, amount_paise: 700 });
    w.add('2026-04', { status: 'CANCELLED' });
    expect(await ensureSalaryRecords(w.db, { now })).toBe(0);
  });

  it('does not go before the joining month', () => {
    const base = world().employee;
    expect(
      planSalaryRecords(
        [{ ...base, date_of_joining: '2026-04-20', salary_from_month: '2026-01' }],
        new Set(),
        '2026-04',
      ).map((p) => p.periodMonth),
    ).toEqual(['2026-04']);
  });

  it('creates nothing for an inactive employee', async () => {
    const w = world({ status: 'INACTIVE' });
    expect(await ensureSalaryRecords(w.db, { now })).toBe(0);
  });

  it('ignores a unique-index clash from a parallel request', async () => {
    const fake = createFakeDb((call) => {
      if (call.table === 'employees') return { data: [world().employee] };
      if (call.op === 'insert') return { error: { message: 'duplicate', code: '23505' } };
      return { data: [] };
    });
    await expect(ensureSalaryRecords(fake.db, { now })).resolves.toBe(0);
  });
});

describe('fixed salary: editing', () => {
  it('keeps old months and changes this month', async () => {
    const w = world();
    await setFixedSalary(w.db, auth, 'e1', 2000, now);
    expect(w.summary()).toEqual([
      ['2026-03', 1000, 'PENDING'],
      ['2026-04', 2000, 'PENDING'],
    ]);
    await ensureSalaryRecords(w.db, { now: new Date('2026-05-02T06:00:00Z') });
    expect(w.summary()[2]).toEqual(['2026-05', 2000, 'PENDING']);
  });

  it.each([
    ['paid', { status: 'PAID', paid_amount_paise: 1000 }],
    ['edited by hand', { amount_paise: 1200 }],
  ])('leaves a %s month alone', async (_name, extra) => {
    const w = world();
    w.add('2026-03');
    w.add('2026-04', extra);
    const result = await setFixedSalary(w.db, auth, 'e1', 2000, now);
    expect(result.thisMonth).toBe('kept');
    expect(w.records[1]).toMatchObject(extra);
  });

  it('starts from this month for a first fixed salary', async () => {
    const w = world({ monthly_salary_paise: 0, salary_from_month: null });
    await setFixedSalary(w.db, auth, 'e1', 1500, now);
    expect(w.summary()).toEqual([['2026-04', 1500, 'PENDING']]);
  });

  it('removing and setting again restores this month', async () => {
    const w = world({ salary_from_month: '2026-04' });
    await ensureSalaryRecords(w.db, { now });
    await setFixedSalary(w.db, auth, 'e1', 0, now);
    expect(w.records[0]).toMatchObject({ status: 'CANCELLED', cancel_reason: FIXED_SALARY_REMOVED });
    await setFixedSalary(w.db, auth, 'e1', 900, now);
    expect(w.summary()).toEqual([['2026-04', 900, 'PENDING']]);
  });

  it('writes an audit row with old and new amounts', async () => {
    const w = world();
    await setFixedSalary(w.db, auth, 'e1', 2000, now);
    const audit = w.calls.find(
      (c) => c.table === 'audit_logs' && (c.payload as { action?: string }).action === 'SALARY_FIXED_UPDATED',
    );
    expect(audit?.payload).toMatchObject({
      actor_id: 'admin',
      old_value: { monthlySalaryPaise: 1000 },
      new_value: { monthlySalaryPaise: 2000 },
    });
  });

  it('rejects inactive employees and negative amounts', async () => {
    await expect(
      setFixedSalary(world({ status: 'INACTIVE' }).db, auth, 'e1', 2000, now),
    ).rejects.toMatchObject({ status: 409 });
    expect(fixedSalaryBodySchema.safeParse({ monthlySalaryPaise: -1 }).success).toBe(false);
  });
});
