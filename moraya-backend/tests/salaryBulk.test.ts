import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';

import { BULK_BATCH_SIZE } from '../src/lib/bulk';
import { todayIST } from '../src/lib/dates';
import { onError } from '../src/middleware/errorHandler';
import { salaryRoutes } from '../src/modules/salary/routes';
import {
  bulkMarkPaidSalarySchema,
  bulkSalaryReasonSchema,
} from '../src/modules/salary/schemas';
import {
  bulkCancelSalaries,
  bulkMarkSalariesPaid,
  bulkMarkSalariesPending,
} from '../src/modules/salary/service';
import type { AppEnv, AuthContext } from '../src/types/env';
import { createFakeDb, type FakeCall, type FakeResult } from './helpers/fakeDb';

const ids = [1, 2, 3, 4, 5].map((n) => `${n}0000000-0000-4000-8000-00000000000${n}`);
const NOW = new Date('2026-12-14T06:00:00.000Z');
const DATE = '2026-12-10';
const REASON = 'Paid by bank transfer';

const admin = {
  employeeId: '33333333-3333-4333-8333-333333333333',
  name: 'Admin',
  role: 'MAIN_ADMIN',
  permissions: ['salary_management'],
} as unknown as AuthContext;

interface Row {
  status: string;
  amount?: number;
  paid?: number;
}

/** A small salary table. Ids that are not listed do not exist. */
function salaryDb(rows: Record<string, Row>) {
  return createFakeDb((call: FakeCall): FakeResult | void => {
    if (call.table !== 'salary_records') return;

    const id = String(call.filters.find((f) => f[1] === 'id' && f[0] === 'eq')?.[2]);
    const row = rows[id];
    if (!row) return { data: null };

    const data = {
      id,
      employee_id: 'e1',
      period_month: '2026-11',
      amount_paise: row.amount ?? 100000,
      paid_amount_paise: row.paid ?? 0,
      credited_date: null,
      status: row.status,
      remarks: 'Keep me',
      cancel_reason: null,
      created_at: '2026-11-01T00:00:00Z',
      employee: { id: 'e1', name: 'Ravi', employee_code: 'E001', designation: 'Surveyor' },
    };

    return { data: call.op === 'update' ? { ...data, ...(call.payload as object) } : data };
  });
}

const updates = (calls: FakeCall[]) =>
  calls.filter((c) => c.table === 'salary_records' && c.op === 'update');
const audits = (calls: FakeCall[]) => calls.filter((c) => c.table === 'audit_logs');

describe('bulkMarkPaidSalarySchema', () => {
  const ok = { ids: [ids[0]], creditedDate: DATE, reason: REASON };
  const valid = (patch: object) => bulkMarkPaidSalarySchema.safeParse({ ...ok, ...patch }).success;

  it('needs a real date and a reason of 5 to 300 characters', () => {
    expect(valid({})).toBe(true);
    expect(valid({ reason: undefined })).toBe(false);
    expect(valid({ reason: '  abc ' })).toBe(false);
    expect(valid({ reason: 'x'.repeat(301) })).toBe(false);
    expect(valid({ creditedDate: '2026-02-30' })).toBe(false);
    expect(valid({ creditedDate: undefined })).toBe(false);
  });

  it('rejects empty, duplicate, bad and too many ids', () => {
    expect(valid({ ids: [] })).toBe(false);
    expect(valid({ ids: [ids[0], ids[0]] })).toBe(false);
    expect(valid({ ids: ['nope'] })).toBe(false);
    expect(ids).toHaveLength(BULK_BATCH_SIZE);
    expect(valid({ ids })).toBe(true);
    expect(valid({ ids: [...ids, '60000000-0000-4000-8000-000000000006'] })).toBe(false);
  });
});

describe('bulkMarkSalariesPaid', () => {
  it('pays pending and partly paid records in full, with one audit entry each', async () => {
    const { db, calls } = salaryDb({
      [ids[0]!]: { status: 'PENDING' },
      [ids[1]!]: { status: 'PARTIALLY_PAID', paid: 40000 },
    });

    const result = await bulkMarkSalariesPaid(db, admin, ids.slice(0, 2), DATE, REASON, NOW);

    expect(result).toEqual({ done: ids.slice(0, 2), failed: [] });
    for (const update of updates(calls)) {
      expect(update.payload).toEqual({
        amount_paise: 100000,
        paid_amount_paise: 100000,
        credited_date: DATE,
        status: 'PAID',
        remarks: 'Keep me',
      });
    }
    expect(audits(calls)).toHaveLength(2);
    expect(audits(calls)[1]?.payload).toMatchObject({
      action: 'SALARY_UPDATED',
      reason: REASON,
      old_value: { status: 'PARTIALLY_PAID', paidAmountPaise: 40000 },
      new_value: { status: 'PAID', paidAmountPaise: 100000, creditedDate: DATE },
    });
  });

  it('skips paid, cancelled and missing records and still does the rest', async () => {
    const { db, calls } = salaryDb({
      [ids[0]!]: { status: 'PAID', paid: 100000 },
      [ids[1]!]: { status: 'CANCELLED' },
      [ids[3]!]: { status: 'PENDING' },
    });

    const result = await bulkMarkSalariesPaid(db, admin, ids.slice(0, 4), DATE, REASON, NOW);

    expect(result.done).toEqual([ids[3]]);
    expect(result.failed.map((f) => [f.id, f.code, f.message])).toEqual([
      [ids[0], 'INVALID_STATE', 'This salary is already paid.'],
      [ids[1], 'INVALID_STATE', 'This salary record is cancelled.'],
      [ids[2], 'NOT_FOUND', expect.any(String)],
    ]);
    expect(updates(calls)).toHaveLength(1);
    expect(audits(calls)).toHaveLength(1);
  });

  it('refuses a future credited date before reading anything', async () => {
    const { db, calls } = salaryDb({ [ids[0]!]: { status: 'PENDING' } });

    await expect(
      bulkMarkSalariesPaid(db, admin, [ids[0]!], '2026-12-15', REASON, NOW),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(calls).toHaveLength(0);
  });
});

describe('bulkSalaryReasonSchema', () => {
  it('needs a reason and unique ids within the batch size', () => {
    const valid = (value: object) => bulkSalaryReasonSchema.safeParse(value).success;

    expect(valid({ ids, reason: REASON })).toBe(true);
    expect(valid({ ids })).toBe(false);
    expect(valid({ ids, reason: 'abc' })).toBe(false);
    expect(valid({ ids: [ids[0], ids[0]], reason: REASON })).toBe(false);
    expect(valid({ ids: [...ids, '60000000-0000-4000-8000-000000000006'], reason: REASON })).toBe(false);
  });
});

describe('bulkMarkSalariesPending', () => {
  it('clears the payment on paid and partly paid rows and skips the others', async () => {
    const { db, calls } = salaryDb({
      [ids[0]!]: { status: 'PAID', paid: 100000 },
      [ids[1]!]: { status: 'PARTIALLY_PAID', paid: 40000 },
      [ids[2]!]: { status: 'PENDING' },
      [ids[3]!]: { status: 'CANCELLED' },
    });

    const result = await bulkMarkSalariesPending(db, admin, ids.slice(0, 4), REASON);

    expect(result.done).toEqual(ids.slice(0, 2));
    expect(result.failed.map((f) => f.message)).toEqual([
      'This salary is already pending.',
      'This salary record is cancelled.',
    ]);
    for (const update of updates(calls)) {
      expect(update.payload).toMatchObject({
        status: 'PENDING',
        paid_amount_paise: 0,
        credited_date: null,
      });
    }
    expect(audits(calls)).toHaveLength(2);
    expect(audits(calls)[0]?.payload).toMatchObject({
      reason: REASON,
      old_value: { status: 'PAID', paidAmountPaise: 100000 },
    });
  });
});

describe('bulkCancelSalaries', () => {
  it('cancels with the reason, one audit entry each, and skips cancelled rows', async () => {
    const { db, calls } = salaryDb({
      [ids[0]!]: { status: 'PENDING' },
      [ids[1]!]: { status: 'CANCELLED' },
      [ids[2]!]: { status: 'PAID', paid: 100000 },
    });

    const result = await bulkCancelSalaries(db, admin, ids.slice(0, 3), REASON);

    expect(result.done).toEqual([ids[0], ids[2]]);
    expect(result.failed).toMatchObject([{ id: ids[1], code: 'INVALID_STATE' }]);
    expect(updates(calls).map((c) => c.payload)).toEqual([
      { status: 'CANCELLED', cancel_reason: REASON },
      { status: 'CANCELLED', cancel_reason: REASON },
    ]);
    expect(audits(calls)).toHaveLength(2);
    expect(audits(calls)[0]?.payload).toMatchObject({ action: 'SALARY_CANCELLED', reason: REASON });
  });
});

describe('the other bulk routes', () => {
  it('need the salary_management permission', async () => {
    for (const path of ['/bulk-mark-pending', '/bulk-cancel']) {
      const { db, calls } = salaryDb({ [ids[0]!]: { status: 'PAID' } });
      const app = new Hono<AppEnv>();
      app.use('*', async (c, next) => {
        c.set('db', db);
        c.set('auth', { ...admin, role: 'SUB_ADMIN', permissions: [] } as AuthContext);
        await next();
      });
      app.route('/', salaryRoutes);
      app.onError(onError);

      const response = await app.request(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ids: [ids[0]], reason: REASON }),
      });

      expect(response.status).toBe(403);
      expect(calls).toHaveLength(0);
    }
  });
});

describe('POST /bulk-mark-paid', () => {
  async function send(permissions: string[], role: string) {
    const { db, calls } = salaryDb({ [ids[0]!]: { status: 'PENDING' } });
    const app = new Hono<AppEnv>();
    app.use('*', async (c, next) => {
      c.set('db', db);
      c.set('auth', { ...admin, role, permissions } as AuthContext);
      await next();
    });
    app.route('/', salaryRoutes);
    app.onError(onError);

    const response = await app.request('/bulk-mark-paid', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ids: [ids[0]], creditedDate: todayIST(), reason: REASON }),
    });

    return { response, calls };
  }

  it('needs the salary_management permission', async () => {
    const denied = await send([], 'SUB_ADMIN');
    expect(denied.response.status).toBe(403);
    expect(updates(denied.calls)).toHaveLength(0);

    const allowed = await send(['salary_management'], 'SUB_ADMIN');
    expect(allowed.response.status).toBe(200);
    expect(await allowed.response.json()).toMatchObject({ data: { done: [ids[0]], failed: [] } });
  });
});
