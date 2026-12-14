import { describe, expect, it, vi } from 'vitest';

import { BULK_BATCH_SIZE, BULK_HEAVY_BATCH_SIZE } from '../src/lib/bulk';
import type { AuthContext, Env } from '../src/types/env';
import { createFakeDb, type FakeCall, type FakeResult } from './helpers/fakeDb';

// Task 7: bulk delete advances, bulk void expenses, one fixed salary for many
// employees, bulk activate / deactivate for employees and sites.

const uuid = (n: number) => `${n}0000000-0000-4000-8000-00000000000${n}`;
const ids = [1, 2, 3, 4, 5].map(uuid);

const admin = {
  employeeId: '33333333-3333-4333-8333-333333333333',
  name: 'Admin',
  role: 'MAIN_ADMIN',
  permissions: [],
} as unknown as AuthContext;

const audits = (calls: FakeCall[]) => calls.filter((c) => c.table === 'audit_logs');

// ---- mocks for the modules that need a lot of rows to run for real ----------

const mocks = vi.hoisted(() => ({
  expenses: new Map<string, { status: string }>(),
  sites: new Map<string, { status: string; status_reason: string | null }>(),
  employees: new Map<
    string,
    { role: string; status: string; user_id: string; employee_code: string; status_reason: string | null }
  >(),
}));

vi.mock('../src/modules/expenses/repo', () => ({
  getExpenseRowById: async (_db: unknown, id: string) => {
    const row = mocks.expenses.get(id);
    return row
      ? { id, expenseNo: `EXP-${id.slice(0, 1)}`, amountPaise: 5000, status: row.status,
          employee: { name: 'Ravi' }, site: { name: 'Site A' } }
      : null;
  },
  updateExpenseVoid: async (_db: unknown, id: string) => {
    const row = mocks.expenses.get(id);
    if (!row || !['VERIFIED', 'PENDING_VERIFICATION'].includes(row.status)) return null;
    row.status = 'CANCELLED';
    return { id, expenseNo: `EXP-${id.slice(0, 1)}`, amountPaise: 5000, status: 'CANCELLED',
      employee: { name: 'Ravi' }, site: { name: 'Site A' } };
  },
  toExpenseListItem: (record: object) => record,
  getExpenseAuditRows: async () => [],
  listExpenseRows: async () => ({ rows: [], total: 0, totals: {}, totalsApproximate: false }),
}));

vi.mock('../src/modules/sites/repo', () => ({
  getSiteById: async (_db: unknown, id: string) => {
    const row = mocks.sites.get(id);
    return row ? { id, name: `Site ${id.slice(0, 1)}`, ...row } : null;
  },
  updateSiteStatus: async (_db: unknown, id: string, status: string, reason: string | null) => {
    const row = mocks.sites.get(id)!;
    row.status = status;
    row.status_reason = reason;
    return { id, name: `Site ${id.slice(0, 1)}`, ...row };
  },
}));

vi.mock('../src/modules/employees/repo', () => ({
  findEmployeeById: async (_db: unknown, id: string) => {
    const row = mocks.employees.get(id);
    if (!row) {
      const { AppError } = await import('../src/lib/errors');
      throw AppError.notFound('Employee');
    }
    return { id, ...row };
  },
  updateEmployee: async (_db: unknown, id: string, patch: Record<string, unknown>) => {
    const row = mocks.employees.get(id)!;
    Object.assign(row, patch);
    return { id, ...row };
  },
  getEmployeeDetail: async (_db: unknown, id: string) => ({ id }),
}));

vi.mock('../src/modules/salary/fixedSalary', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/modules/salary/fixedSalary')>()),
  closeSalaryMonths: async () => undefined,
  restartSalaryMonths: async () => undefined,
}));

vi.mock('../src/lib/supabase', () => ({
  getAdminClient: () => ({ auth: { admin: { updateUserById: async () => ({ error: null }) } } }),
}));

const { bulkDeleteAdvanceSchema } = await import('../src/modules/advances/schemas');
const { bulkVoidExpenseBodySchema } = await import('../src/modules/expenses/schemas');
const { bulkFixedSalaryBodySchema } = await import('../src/modules/salary/schemas');
const { bulkEmployeeStatusSchema } = await import('../src/modules/employees/schemas');
const { bulkSiteStatusSchema } = await import('../src/modules/sites/schemas');
const { bulkDeleteAdvances } = await import('../src/modules/advances/service');
const { bulkVoidExpenses } = await import('../src/modules/expenses/service');
const { bulkSetFixedSalary } = await import('../src/modules/salary/fixedSalary');
const { bulkChangeEmployeeStatus } = await import('../src/modules/employees/service');
const { bulkChangeSiteStatus } = await import('../src/modules/sites/service');

// ---- schemas ------------------------------------------------------------------

describe('bulk id lists', () => {
  const lists: [string, (ids: string[]) => boolean, number][] = [
    ['advances', (v) => bulkDeleteAdvanceSchema.safeParse({ ids: v }).success, BULK_BATCH_SIZE],
    ['expenses', (v) => bulkVoidExpenseBodySchema.safeParse({ ids: v, reason: 'Duplicate bill' }).success, BULK_BATCH_SIZE],
    ['sites', (v) => bulkSiteStatusSchema.safeParse({ ids: v, status: 'ACTIVE' }).success, BULK_BATCH_SIZE],
    ['fixed salary', (v) => bulkFixedSalaryBodySchema.safeParse({ employeeIds: v, monthlySalaryPaise: 100 }).success, BULK_HEAVY_BATCH_SIZE],
    ['employees', (v) => bulkEmployeeStatusSchema.safeParse({ ids: v, action: 'REACTIVATE' }).success, BULK_HEAVY_BATCH_SIZE],
  ];

  for (const [name, valid, max] of lists) {
    it(`${name}: accepts up to ${max}, rejects empty, duplicate, bad and too many ids`, () => {
      expect(valid(ids.slice(0, max))).toBe(true);
      expect(valid(ids.slice(0, max + 1))).toBe(max === BULK_BATCH_SIZE && ids.length <= max);
      expect(valid([])).toBe(false);
      expect(valid([ids[0]!, ids[0]!])).toBe(false);
      expect(valid(['nope'])).toBe(false);
    });
  }

  it('the heavy size is smaller than the normal one', () => {
    expect(BULK_HEAVY_BATCH_SIZE).toBeLessThan(BULK_BATCH_SIZE);
  });
});

describe('bulk reasons', () => {
  it('void needs a reason of 5 to 300 characters', () => {
    const ok = (reason?: string) =>
      bulkVoidExpenseBodySchema.safeParse({ ids: [ids[0]], reason }).success;

    expect(ok('Entered twice')).toBe(true);
    expect(ok(undefined)).toBe(false);
    expect(ok('  abc ')).toBe(false);
    expect(ok('x'.repeat(301))).toBe(false);
  });

  it('deactivating an employee or a site needs a reason; activating does not', () => {
    const emp = (action: string, reason?: string) =>
      bulkEmployeeStatusSchema.safeParse({ ids: [ids[0]], action, reason }).success;
    const site = (status: string, reason?: string) =>
      bulkSiteStatusSchema.safeParse({ ids: [ids[0]], status, reason }).success;

    expect(emp('DEACTIVATE')).toBe(false);
    expect(emp('DEACTIVATE', 'abc')).toBe(false);
    expect(emp('DEACTIVATE', 'Left the company')).toBe(true);
    expect(emp('REACTIVATE')).toBe(true);
    expect(emp('REVOKE', 'Left the company')).toBe(false);

    expect(site('INACTIVE')).toBe(false);
    expect(site('INACTIVE', 'Work stopped')).toBe(true);
    expect(site('ACTIVE')).toBe(true);
    expect(site('COMPLETED', 'Work done')).toBe(false);
  });

  it('fixed salary takes a non-negative amount and nothing else', () => {
    const ok = (body: object) =>
      bulkFixedSalaryBodySchema.safeParse({ employeeIds: [ids[0]], ...body }).success;

    expect(ok({ monthlySalaryPaise: 0 })).toBe(true);
    expect(ok({ monthlySalaryPaise: 2500000 })).toBe(true);
    expect(ok({ monthlySalaryPaise: -1 })).toBe(false);
    expect(ok({ monthlySalaryPaise: 1.5 })).toBe(false);
    expect(ok({})).toBe(false);
    expect(ok({ monthlySalaryPaise: 100, extra: 1 })).toBe(false);
  });
});

// ---- 7.4 advances ---------------------------------------------------------------

function advanceDb(live: Set<string>) {
  return createFakeDb((call: FakeCall): FakeResult | void => {
    if (call.table !== 'salary_advances') return;

    const id = String(call.filters.find((f) => f[0] === 'eq' && f[1] === 'id')?.[2]);
    if (!live.has(id)) return { data: null };

    return {
      data: {
        id,
        employee_id: 'e1',
        advance_date: '2026-12-01',
        amount_paise: 200000,
        note: null,
        created_at: '2026-12-01T00:00:00Z',
        employee: { id: 'e1', name: 'Ravi', employee_code: 'EMP-001', designation: 'Surveyor' },
      },
    };
  });
}

describe('bulkDeleteAdvances', () => {
  it('deletes each advance (soft delete) with one audit entry each', async () => {
    const { db, calls } = advanceDb(new Set(ids.slice(0, 3)));

    const result = await bulkDeleteAdvances(db, admin, ids.slice(0, 3));

    expect(result).toEqual({ done: ids.slice(0, 3), failed: [] });

    const updates = calls.filter((c) => c.table === 'salary_advances' && c.op === 'update');
    expect(updates).toHaveLength(3);
    for (const update of updates) {
      expect(update.payload).toMatchObject({ deleted_by: admin.employeeId });
      expect((update.payload as { deleted_at: string }).deleted_at).toBeTruthy();
    }

    expect(audits(calls)).toHaveLength(3);
    expect(audits(calls)[0]?.payload).toMatchObject({
      action: 'ADVANCE_DELETED',
      entity_type: 'ADVANCE',
      entity_id: ids[0],
    });
  });

  it('reports a missing advance and still deletes the rest', async () => {
    const { db, calls } = advanceDb(new Set([ids[0]!, ids[2]!]));

    const result = await bulkDeleteAdvances(db, admin, ids.slice(0, 3));

    expect(result.done).toEqual([ids[0], ids[2]]);
    expect(result.failed).toEqual([
      { id: ids[1], code: 'NOT_FOUND', message: expect.any(String) },
    ]);
    expect(audits(calls)).toHaveLength(2);
  });
});

// ---- 7.6 expenses ---------------------------------------------------------------

describe('bulkVoidExpenses', () => {
  it('voids open expenses with the one reason and one audit entry each', async () => {
    mocks.expenses.clear();
    mocks.expenses.set(ids[0]!, { status: 'VERIFIED' });
    mocks.expenses.set(ids[1]!, { status: 'PENDING_VERIFICATION' });
    const { db, calls } = createFakeDb(() => undefined);

    const result = await bulkVoidExpenses(db, admin, ids.slice(0, 2), 'Entered twice');

    expect(result).toEqual({ done: ids.slice(0, 2), failed: [] });
    expect(audits(calls)).toHaveLength(2);
    for (const audit of audits(calls)) {
      expect(audit.payload).toMatchObject({ action: 'EXPENSE_VOIDED', reason: 'Entered twice' });
    }
  });

  it('skips voided and missing expenses with a message', async () => {
    mocks.expenses.clear();
    mocks.expenses.set(ids[0]!, { status: 'CANCELLED' });
    mocks.expenses.set(ids[1]!, { status: 'VERIFIED' });
    const { db, calls } = createFakeDb(() => undefined);

    const result = await bulkVoidExpenses(db, admin, ids.slice(0, 3), 'Entered twice');

    expect(result.done).toEqual([ids[1]]);
    expect(result.failed.map((f) => [f.id, f.code])).toEqual([
      [ids[0], 'INVALID_STATE'],
      [ids[2], 'NOT_FOUND'],
    ]);
    expect(audits(calls)).toHaveLength(1);
  });
});

// ---- 7.5 fixed salary -----------------------------------------------------------

describe('bulkSetFixedSalary', () => {
  it('reports inactive and missing employees and keeps going', async () => {
    const { db, calls } = createFakeDb((call): FakeResult | void => {
      if (call.table !== 'employees' || call.op !== 'select') return;

      const id = String(call.filters.find((f) => f[0] === 'eq' && f[1] === 'id')?.[2]);

      if (id === ids[0]) {
        // Already at this amount: nothing to change, so it counts as done.
        return { data: { id, name: 'Ravi', status: 'ACTIVE', monthly_salary_paise: 3000000, salary_from_month: '2026-01' } };
      }
      if (id === ids[1]) {
        return { data: { id, name: 'Sita', status: 'INACTIVE', monthly_salary_paise: 0, salary_from_month: null } };
      }
      return { data: null };
    });

    const result = await bulkSetFixedSalary(db, admin, ids.slice(0, 3), 3000000);

    expect(result.done).toEqual([ids[0]]);
    expect(result.failed.map((f) => [f.id, f.code])).toEqual([
      [ids[1], 'INVALID_STATE'],
      [ids[2], 'NOT_FOUND'],
    ]);
    // The employee that was already at this amount is not written or audited.
    expect(calls.filter((c) => c.op === 'update' || c.table === 'audit_logs')).toHaveLength(0);
  });
});

// ---- 7.7 employees --------------------------------------------------------------

const env = {} as Env;
const employee = (patch: object = {}) => ({
  role: 'WORKER',
  status: 'ACTIVE',
  user_id: 'u1',
  employee_code: 'EMP-001',
  status_reason: null,
  ...patch,
});

describe('bulkChangeEmployeeStatus', () => {
  it('deactivates active workers with the reason and one audit entry each', async () => {
    mocks.employees.clear();
    mocks.employees.set(ids[0]!, employee());
    mocks.employees.set(ids[1]!, employee());
    const { db, calls } = createFakeDb(() => undefined);

    const result = await bulkChangeEmployeeStatus(
      env, db, admin, ids.slice(0, 2), 'DEACTIVATE', 'Left the company',
    );

    expect(result).toEqual({ done: ids.slice(0, 2), failed: [] });
    expect(mocks.employees.get(ids[0]!)?.status).toBe('INACTIVE');
    expect(audits(calls)).toHaveLength(2);
    expect(audits(calls)[0]?.payload).toMatchObject({
      action: 'EMPLOYEE_DEACTIVATED',
      reason: 'Left the company',
      old_value: { status: 'ACTIVE' },
      new_value: { status: 'INACTIVE' },
    });
  });

  it('skips yourself, the main admin and rows in the wrong state', async () => {
    mocks.employees.clear();
    mocks.employees.set(admin.employeeId, employee({ role: 'MAIN_ADMIN' }));
    mocks.employees.set(ids[1]!, employee({ role: 'MAIN_ADMIN' }));
    mocks.employees.set(ids[2]!, employee({ status: 'INACTIVE' }));
    mocks.employees.set(ids[3]!, employee());
    const { db, calls } = createFakeDb(() => undefined);

    const result = await bulkChangeEmployeeStatus(
      env, db, admin,
      [admin.employeeId, ids[1]!, ids[2]!, ids[3]!, ids[4]!],
      'DEACTIVATE', 'Left the company',
    );

    expect(result.done).toEqual([ids[3]]);
    expect(result.failed.map((f) => f.id)).toEqual([admin.employeeId, ids[1], ids[2], ids[4]]);
    expect(result.failed.find((f) => f.id === ids[2])?.code).toBe('INVALID_STATE');
    expect(result.failed.find((f) => f.id === ids[4])?.code).toBe('NOT_FOUND');
    expect(audits(calls)).toHaveLength(1);
  });

  it('reactivates inactive employees', async () => {
    mocks.employees.clear();
    mocks.employees.set(ids[0]!, employee({ status: 'INACTIVE' }));
    mocks.employees.set(ids[1]!, employee({ status: 'ACTIVE' }));
    const { db, calls } = createFakeDb(() => undefined);

    const result = await bulkChangeEmployeeStatus(
      env, db, admin, ids.slice(0, 2), 'REACTIVATE', null,
    );

    expect(result.done).toEqual([ids[0]]);
    expect(result.failed.map((f) => f.code)).toEqual(['INVALID_STATE']);
    expect(mocks.employees.get(ids[0]!)?.status).toBe('ACTIVE');
    expect(audits(calls)).toHaveLength(1);
    expect(audits(calls)[0]?.payload).toMatchObject({ action: 'EMPLOYEE_REACTIVATED' });
  });
});

// ---- 7.7 sites ------------------------------------------------------------------

describe('bulkChangeSiteStatus', () => {
  it('deactivates sites with the reason and one audit entry each', async () => {
    mocks.sites.clear();
    mocks.sites.set(ids[0]!, { status: 'ACTIVE', status_reason: null });
    mocks.sites.set(ids[1]!, { status: 'COMPLETED', status_reason: null });
    const { db, calls } = createFakeDb(() => undefined);

    const result = await bulkChangeSiteStatus(db, admin, ids.slice(0, 2), 'INACTIVE', 'Work stopped');

    expect(result).toEqual({ done: ids.slice(0, 2), failed: [] });
    expect(audits(calls)).toHaveLength(2);
    expect(audits(calls)[0]?.payload).toMatchObject({
      action: 'SITE_STATUS_CHANGED',
      reason: 'Work stopped',
      old_value: { status: 'ACTIVE' },
      new_value: { status: 'INACTIVE', statusReason: 'Work stopped' },
    });
  });

  it('skips sites already in the status and completed sites activated without a reason', async () => {
    mocks.sites.clear();
    mocks.sites.set(ids[0]!, { status: 'ACTIVE', status_reason: null });
    mocks.sites.set(ids[1]!, { status: 'COMPLETED', status_reason: null });
    mocks.sites.set(ids[2]!, { status: 'INACTIVE', status_reason: 'Paused' });
    const { db, calls } = createFakeDb(() => undefined);

    const result = await bulkChangeSiteStatus(db, admin, ids.slice(0, 4), 'ACTIVE', null);

    expect(result.done).toEqual([ids[2]]);
    expect(result.failed.map((f) => [f.id, f.code])).toEqual([
      [ids[0], 'INVALID_STATE'],
      [ids[1], 'VALIDATION_ERROR'],
      [ids[3], 'NOT_FOUND'],
    ]);
    expect(audits(calls)).toHaveLength(1);
  });
});
