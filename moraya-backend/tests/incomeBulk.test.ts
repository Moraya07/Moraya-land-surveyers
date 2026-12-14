import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';

import { BULK_BATCH_SIZE } from '../src/lib/bulk';
import { todayIST } from '../src/lib/dates';
import { onError } from '../src/middleware/errorHandler';
import { incomeRoutes } from '../src/modules/income/routes';
import { bulkReceiveIncomeSchema } from '../src/modules/income/schemas';
import { bulkReceiveIncomes } from '../src/modules/income/service';
import type { AppEnv, AuthContext } from '../src/types/env';
import { createFakeDb, type FakeCall, type FakeResult } from './helpers/fakeDb';

const ids = [1, 2, 3, 4, 5].map((n) => `${n}0000000-0000-4000-8000-00000000000${n}`);
const DATE = '2026-01-10';
const REASON = 'Money received in bank';

const admin = {
  employeeId: '33333333-3333-4333-8333-333333333333',
  name: 'Admin',
  role: 'MAIN_ADMIN',
  permissions: ['income_management'],
} as unknown as AuthContext;

interface Row {
  status: string;
  received?: number;
  invoiceId?: string;
}

/** A small income table. Ids that are not listed do not exist. */
function incomeDb(rows: Record<string, Row>) {
  return createFakeDb((call: FakeCall): FakeResult | void => {
    if (call.table !== 'site_income') return;

    const id = String(call.filters.find((f) => f[0] === 'eq' && f[1] === 'id')?.[2]);
    const row = rows[id];
    if (!row) return { data: null };

    const data = {
      id,
      income_no: 'IN-2026-00001',
      site_id: 's1',
      income_date: '2025-12-01',
      amount_paise: 150000,
      received_paise: row.received ?? 0,
      reference: 'Ref',
      remarks: 'Keep me',
      status: row.status,
      invoice_id: row.invoiceId ?? null,
      cancel_reason: null,
      created_at: '2025-12-01T00:00:00Z',
      site: { id: 's1', name: 'Site A', client_name: 'Client' },
      invoice: null,
    };

    return { data: call.op === 'update' ? { ...data, ...(call.payload as object) } : data };
  });
}

const updates = (calls: FakeCall[]) =>
  calls.filter((c) => c.table === 'site_income' && c.op === 'update');
const audits = (calls: FakeCall[]) => calls.filter((c) => c.table === 'audit_logs');

describe('bulkReceiveIncomeSchema', () => {
  const ok = { ids: [ids[0]], incomeDate: DATE, reason: REASON };
  const valid = (patch: object) => bulkReceiveIncomeSchema.safeParse({ ...ok, ...patch }).success;

  it('needs a real date and a reason of 5 to 300 characters', () => {
    expect(valid({})).toBe(true);
    expect(valid({ reason: undefined })).toBe(false);
    expect(valid({ reason: ' abc ' })).toBe(false);
    expect(valid({ reason: 'x'.repeat(301) })).toBe(false);
    expect(valid({ incomeDate: '2026-02-30' })).toBe(false);
  });

  it('rejects empty, duplicate and too many ids', () => {
    expect(ids).toHaveLength(BULK_BATCH_SIZE);
    expect(valid({ ids })).toBe(true);
    expect(valid({ ids: [] })).toBe(false);
    expect(valid({ ids: [ids[0], ids[0]] })).toBe(false);
    expect(valid({ ids: [...ids, '60000000-0000-4000-8000-000000000006'] })).toBe(false);
  });
});

describe('bulkReceiveIncomes', () => {
  it('receives pending and partly received records in full, with one audit entry each', async () => {
    const { db, calls } = incomeDb({
      [ids[0]!]: { status: 'PENDING' },
      [ids[1]!]: { status: 'PARTIALLY_RECEIVED', received: 50000 },
    });

    const result = await bulkReceiveIncomes(db, admin, ids.slice(0, 2), DATE, REASON);

    expect(result).toEqual({ done: ids.slice(0, 2), failed: [] });
    for (const update of updates(calls)) {
      expect(update.payload).toEqual({
        income_date: DATE,
        amount_paise: 150000,
        received_paise: 150000,
        status: 'RECEIVED',
      });
    }
    expect(audits(calls)).toHaveLength(2);
    expect(audits(calls)[1]?.payload).toMatchObject({
      action: 'INCOME_UPDATED',
      reason: REASON,
      old_value: { status: 'PARTIALLY_RECEIVED', receivedPaise: 50000 },
      new_value: { status: 'RECEIVED', receivedPaise: 150000, incomeDate: DATE },
    });
  });

  it('skips received, cancelled, invoice-linked and missing records and does the rest', async () => {
    const { db, calls } = incomeDb({
      [ids[0]!]: { status: 'RECEIVED', received: 150000 },
      [ids[1]!]: { status: 'CANCELLED' },
      [ids[2]!]: { status: 'PENDING', invoiceId: 'inv-1' },
      [ids[4]!]: { status: 'PENDING' },
    });

    const result = await bulkReceiveIncomes(db, admin, ids, DATE, REASON);

    expect(result.done).toEqual([ids[4]]);
    expect(result.failed.map((f) => [f.id, f.code])).toEqual([
      [ids[0], 'INVALID_STATE'],
      [ids[1], 'INVALID_STATE'],
      [ids[2], 'LOCKED'],
      [ids[3], 'NOT_FOUND'],
    ]);
    expect(updates(calls)).toHaveLength(1);
    expect(audits(calls)).toHaveLength(1);
  });

  it('refuses a future income date before reading anything', async () => {
    const { db, calls } = incomeDb({ [ids[0]!]: { status: 'PENDING' } });

    await expect(
      bulkReceiveIncomes(db, admin, [ids[0]!], '2999-01-01', REASON),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(calls).toHaveLength(0);
  });
});

describe('POST /bulk-receive', () => {
  async function send(permissions: string[]) {
    const { db, calls } = incomeDb({ [ids[0]!]: { status: 'PENDING' } });
    const app = new Hono<AppEnv>();
    app.use('*', async (c, next) => {
      c.set('db', db);
      c.set('auth', { ...admin, role: 'SUB_ADMIN', permissions } as AuthContext);
      await next();
    });
    app.route('/', incomeRoutes);
    app.onError(onError);

    const response = await app.request('/bulk-receive', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ids: [ids[0]], incomeDate: todayIST(), reason: REASON }),
    });

    return { response, calls };
  }

  it('needs the income_management permission', async () => {
    const denied = await send([]);
    expect(denied.response.status).toBe(403);
    expect(denied.calls).toHaveLength(0);

    const allowed = await send(['income_management']);
    expect(allowed.response.status).toBe(200);
  });
});
