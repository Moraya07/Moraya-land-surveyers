import { describe, expect, it } from 'vitest';

import {
  approveWorkEntry,
  bulkApproveWorkEntries,
  cancelWorkEntry,
  rejectWorkEntry,
  requestWorkEntryChanges,
} from '../src/modules/verification/service';
import { createWork, submitWork } from '../src/modules/worker/service';
import type { AuthContext } from '../src/types/env';
import { createFakeDb, type FakeCall, type FakeResult } from './helpers/fakeDb';

const ADMIN = '33333333-3333-4333-8333-333333333333';
const WORKER = '44444444-4444-4444-8444-444444444444';
const SITE = '11111111-1111-4111-8111-111111111111';
const WORK_ID = '22222222-2222-4222-8222-222222222222';
const WORK_ID_2 = '55555555-5555-4555-8555-555555555555';

const admin = {
  employeeId: ADMIN,
  name: 'Admin',
  role: 'MAIN_ADMIN',
  permissions: ['verification'],
} as unknown as AuthContext;

const worker = {
  employeeId: WORKER,
  name: 'Worker',
  role: 'WORKER',
  permissions: [],
} as unknown as AuthContext;

interface Opts {
  rate?: number | null;
  status?: string;
  transitionError?: boolean;
}

function responder(opts: Opts = {}) {
  const status = opts.status ?? 'PENDING_VERIFICATION';

  return (call: FakeCall): FakeResult | void => {
    if (call.table === 'rpc:next_doc_no') return { data: 'IN-2026-00001' };

    if (call.table === 'rpc:transition_work_entry') {
      return opts.transitionError
        ? { error: { message: 'INVALID_STATE: nope' } }
        : { data: {} };
    }

    if (call.table === 'sites') {
      return {
        data: {
          id: SITE,
          name: 'Site A',
          status: 'ACTIVE',
          default_rate_paise: opts.rate === undefined ? 150000 : opts.rate,
        },
      };
    }

    if (call.table === 'site_income' && call.op === 'insert') {
      return { data: { id: 'inc-1' } };
    }

    if (call.table === 'work_entries' && call.op === 'select') {
      if (!call.single) return { data: [] };

      return {
        data: {
          id: WORK_ID,
          entry_no: 'WE-2026-00001',
          status,
          surveyor_id: WORKER,
          created_by: WORKER,
          site_id: SITE,
          work_date: '2026-01-10',
          work_time: '09:30:00',
          assistant_id: null,
          remarks: null,
          version: 2,
          surveyor: { name: 'Worker' },
          site: { name: 'Site A' },
        },
      };
    }
  };
}

const incomeCalls = (calls: FakeCall[]) =>
  calls.filter((c) => c.table === 'site_income');

const incomeWrites = (calls: FakeCall[]) =>
  incomeCalls(calls).filter((c) => c.op !== 'select');

describe('submit does not change site income', () => {
  it('a new submitted entry creates no income', async () => {
    const { db, calls } = createFakeDb((call) => {
      if (call.table === 'work_entries' && call.op === 'insert') {
        return { data: { id: WORK_ID } };
      }
      return responder()(call);
    });

    await createWork(db, worker, {
      siteId: SITE,
      workDate: '2026-01-10',
      workTime: '09:30',
    }).catch(() => undefined); // reading the detail back needs more fake data

    expect(
      calls.some((c) => c.table === 'rpc:transition_work_entry'),
    ).toBe(true);
    expect(incomeCalls(calls)).toHaveLength(0);
  });

  it('resubmit after changes requested does nothing to income', async () => {
    const { db, calls } = createFakeDb(
      responder({ status: 'CHANGES_REQUESTED' }),
    );

    await submitWork(db, worker, WORK_ID).catch(() => undefined);

    const submit = calls.find((c) => c.table === 'rpc:transition_work_entry');
    expect(submit?.payload).toMatchObject({ p_action: 'SUBMIT' });
    expect(incomeCalls(calls)).toHaveLength(0);
  });
});

describe('approval creates the visit income', () => {
  it('creates a PENDING income for the site rate, before the approval', async () => {
    const { db, calls } = createFakeDb(responder());

    await approveWorkEntry(db, admin, WORK_ID).catch(() => undefined);

    const insert = calls.findIndex(
      (c) => c.table === 'site_income' && c.op === 'insert',
    );
    const approve = calls.findIndex(
      (c) => c.table === 'rpc:transition_work_entry',
    );

    expect(insert).toBeGreaterThan(-1);
    expect(insert).toBeLessThan(approve);
    expect(calls[insert]?.payload).toMatchObject({
      site_id: SITE,
      amount_paise: 150000,
      received_paise: 0,
      status: 'PENDING',
      work_entry_id: WORK_ID,
      income_date: '2026-01-10',
    });
    expect(calls[approve]?.payload).toMatchObject({ p_action: 'APPROVE' });
  });

  it('creates no income when the site has no visit rate', async () => {
    const { db, calls } = createFakeDb(responder({ rate: null }));

    await approveWorkEntry(db, admin, WORK_ID).catch(() => undefined);

    expect(incomeWrites(calls)).toHaveLength(0);
    expect(
      calls.some((c) => c.table === 'rpc:transition_work_entry'),
    ).toBe(true);
  });

  it('removes the income again when the approval fails', async () => {
    const { db, calls } = createFakeDb(responder({ transitionError: true }));

    await expect(approveWorkEntry(db, admin, WORK_ID)).rejects.toBeTruthy();

    const undo = calls.find(
      (c) => c.table === 'site_income' && c.op === 'delete',
    );
    expect(undo?.filters).toContainEqual(['eq', 'id', 'inc-1']);
    expect(undo?.filters).toContainEqual(['eq', 'status', 'PENDING']);
    expect(undo?.filters).toContainEqual(['eq', 'received_paise', 0]);
  });

  it('leaves nothing behind when the entry is not pending', async () => {
    const { db, calls } = createFakeDb(responder({ status: 'VERIFIED' }));

    await expect(approveWorkEntry(db, admin, WORK_ID)).rejects.toBeTruthy();

    expect(incomeCalls(calls)).toHaveLength(0);
    expect(
      calls.some((c) => c.table === 'rpc:transition_work_entry'),
    ).toBe(false);
  });

  it('bulk approve creates one income per approved entry', async () => {
    const { db, calls } = createFakeDb(responder());

    await bulkApproveWorkEntries(db, admin, [WORK_ID, WORK_ID_2]);

    const inserts = calls.filter(
      (c) => c.table === 'site_income' && c.op === 'insert',
    );
    expect(inserts).toHaveLength(2);
  });
});

describe('no approval, no income change', () => {
  it('request changes does not touch income', async () => {
    const { db, calls } = createFakeDb(responder());

    await requestWorkEntryChanges(db, admin, WORK_ID, 'Fix the date').catch(
      () => undefined,
    );

    expect(incomeCalls(calls)).toHaveLength(0);
  });

  it('reject cancels only a pending income', async () => {
    const { db, calls } = createFakeDb(responder());

    await rejectWorkEntry(db, admin, WORK_ID, 'Wrong site').catch(
      () => undefined,
    );

    const update = calls.find(
      (c) => c.table === 'site_income' && c.op === 'update',
    );
    expect(update?.payload).toMatchObject({ status: 'CANCELLED' });
    expect(update?.filters).toContainEqual(['eq', 'status', 'PENDING']);
    expect(incomeWrites(calls).every((c) => c.op === 'update')).toBe(true);
  });
});

describe('reverse path', () => {
  it('cancelling an approved entry cancels its still-pending income', async () => {
    const { db, calls } = createFakeDb(responder({ status: 'VERIFIED' }));

    await cancelWorkEntry(db, admin, WORK_ID, 'Entered by mistake').catch(
      () => undefined,
    );

    const update = calls.find(
      (c) => c.table === 'site_income' && c.op === 'update',
    );
    expect(update?.payload).toMatchObject({ status: 'CANCELLED' });
    expect(update?.filters).toContainEqual(['eq', 'work_entry_id', WORK_ID]);
    expect(update?.filters).toContainEqual(['eq', 'status', 'PENDING']);
    // Received (or partly received) money is never matched by this update.
    expect(
      update?.filters.some(
        (f) => f[1] === 'status' && f[2] !== 'PENDING',
      ),
    ).toBe(false);
  });
});
