import { describe, expect, it } from 'vitest';

import {
  cancelVisitIncome,
  ensureVisitIncome,
} from '../src/modules/worker/visitIncome';
import { createWork } from '../src/modules/worker/service';
import type { AuthContext } from '../src/types/env';
import { createFakeDb, type FakeCall, type FakeResult } from './helpers/fakeDb';

const ME = '33333333-3333-4333-8333-333333333333';
const SITE = '11111111-1111-4111-8111-111111111111';
const WORK_ID = '22222222-2222-4222-8222-222222222222';

const work = {
  id: WORK_ID,
  entryNo: 'WE-2026-00001',
  siteId: SITE,
  workDate: '2026-01-10',
};

function responder(opts: { rate: number | null; existing?: unknown }) {
  return (call: FakeCall): FakeResult | void => {
    if (call.table === 'sites') {
      return {
        data: { id: SITE, name: 'Site A', status: 'ACTIVE', default_rate_paise: opts.rate },
      };
    }
    if (call.table === 'site_income' && call.op === 'select') {
      return { data: opts.existing ?? null };
    }
    if (call.table === 'site_income' && call.op === 'insert') {
      return { data: { id: 'inc-1' } };
    }
    if (call.table === 'rpc:next_doc_no') return { data: 'IN-2026-00001' };
  };
}

describe('visit rate becomes a pending income', () => {
  it('creates a PENDING income for the site rate', async () => {
    const { db, calls } = createFakeDb(responder({ rate: 150000 }));

    const result = await ensureVisitIncome(db, ME, work);

    expect(result).toEqual({ id: 'inc-1', created: true });
    const insert = calls.find((c) => c.table === 'site_income' && c.op === 'insert');
    expect(insert?.payload).toMatchObject({
      site_id: SITE,
      amount_paise: 150000,
      received_paise: 0,
      status: 'PENDING',
      work_entry_id: WORK_ID,
      income_date: '2026-01-10',
    });
  });

  it('creates nothing when the site has no visit rate', async () => {
    const { db, calls } = createFakeDb(responder({ rate: null }));

    expect(await ensureVisitIncome(db, ME, work)).toBeNull();
    expect(calls.some((c) => c.op === 'insert')).toBe(false);
  });

  it('on resubmit keeps the same income and refreshes a pending amount', async () => {
    const { db, calls } = createFakeDb(
      responder({
        rate: 200000,
        existing: {
          id: 'inc-1',
          status: 'PENDING',
          site_id: SITE,
          income_date: '2026-01-10',
          amount_paise: 150000,
        },
      }),
    );

    const result = await ensureVisitIncome(db, ME, work);

    expect(result).toEqual({ id: 'inc-1', created: false });
    expect(calls.some((c) => c.op === 'insert')).toBe(false);
    const update = calls.find((c) => c.table === 'site_income' && c.op === 'update');
    expect(update?.payload).toMatchObject({ amount_paise: 200000 });
  });

  it('never changes an income the admin already received', async () => {
    const { db, calls } = createFakeDb(
      responder({
        rate: 200000,
        existing: {
          id: 'inc-1',
          status: 'RECEIVED',
          site_id: SITE,
          income_date: '2026-01-10',
          amount_paise: 150000,
        },
      }),
    );

    await ensureVisitIncome(db, ME, work);

    expect(calls.some((c) => c.op === 'update' || c.op === 'insert')).toBe(false);
  });

  it('cancels only a PENDING income', async () => {
    const { db, calls } = createFakeDb(() => undefined);

    await cancelVisitIncome(db, WORK_ID, 'Work entry cancelled');

    const update = calls.find((c) => c.op === 'update');
    expect(update?.payload).toMatchObject({ status: 'CANCELLED' });
    expect(update?.filters).toContainEqual(['eq', 'status', 'PENDING']);
    expect(update?.filters).toContainEqual(['eq', 'work_entry_id', WORK_ID]);
  });

  it('is created when a worker submits new work', async () => {
    const auth = { employeeId: ME, name: 'W', role: 'WORKER', permissions: [] } as unknown as AuthContext;
    const base = responder({ rate: 150000 });
    const { db, calls } = createFakeDb((call) => {
      if (call.table === 'rpc:transition_work_entry') return { data: {} };
      if (call.table === 'work_entries' && call.op === 'insert') return { data: { id: WORK_ID } };
      if (call.table === 'work_entries' && call.op === 'select') {
        return call.single ? { data: null } : { data: [] };
      }
      return base(call);
    });

    await createWork(
      db,
      auth,
      { siteId: SITE, workDate: '2026-01-10', workTime: '09:30' },
    ).catch(() => undefined); // reading the detail back needs more fake data

    const income = calls.findIndex((c) => c.table === 'site_income' && c.op === 'insert');
    const submit = calls.findIndex((c) => c.table === 'rpc:transition_work_entry');
    expect(income).toBeGreaterThan(-1);
    expect(income).toBeLessThan(submit);
  });
});
