import { describe, expect, it } from 'vitest';

import {
  BULK_BATCH_SIZE,
  bulkFailureFrom,
  runBulk,
} from '../src/lib/bulk';
import { AppError } from '../src/lib/errors';
import { bulkApproveWorkEntries } from '../src/modules/verification/service';
import type { AuthContext } from '../src/types/env';
import { createFakeDb, type FakeCall, type FakeResult } from './helpers/fakeDb';

describe('runBulk', () => {
  it('returns every id as done when nothing fails', async () => {
    const seen: string[] = [];

    const result = await runBulk(['a', 'b', 'c'], async (id) => {
      seen.push(id);
    });

    expect(result).toEqual({ done: ['a', 'b', 'c'], failed: [] });
    expect(seen).toEqual(['a', 'b', 'c']);
  });

  it('keeps going after a failure and reports the code and message', async () => {
    const result = await runBulk(['a', 'b', 'c'], async (id) => {
      if (id === 'b') throw AppError.conflict('Not pending.', 'INVALID_STATE');
    });

    expect(result.done).toEqual(['a', 'c']);
    expect(result.failed).toEqual([
      { id: 'b', code: 'INVALID_STATE', message: 'Not pending.' },
    ]);
  });

  it('runs one row at a time, in the order sent', async () => {
    let running = 0;
    let maxRunning = 0;
    const order: string[] = [];

    await runBulk(['1', '2', '3', '4'], async (id) => {
      running += 1;
      maxRunning = Math.max(maxRunning, running);
      await new Promise((resolve) => setTimeout(resolve, 1));
      order.push(id);
      running -= 1;
    });

    expect(maxRunning).toBe(1);
    expect(order).toEqual(['1', '2', '3', '4']);
  });

  it('hides the detail of an unexpected error', () => {
    expect(bulkFailureFrom(new Error('database password leaked'))).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong. Please try again.',
    });
  });

  it('has a batch size that fits the Free plan limit of 50 calls', () => {
    // 3 calls for sign-in and permission, 8 for the heaviest approval row.
    expect(3 + BULK_BATCH_SIZE * 8).toBeLessThanOrEqual(50);
  });
});

const ADMIN = '33333333-3333-4333-8333-333333333333';
const SITE = '11111111-1111-4111-8111-111111111111';
const GOOD = '22222222-2222-4222-8222-222222222222';
const MISSING = '55555555-5555-4555-8555-555555555555';

const admin = {
  employeeId: ADMIN,
  name: 'Admin',
  role: 'MAIN_ADMIN',
  permissions: ['verification'],
} as unknown as AuthContext;

function responder(call: FakeCall): FakeResult | void {
  if (call.table === 'rpc:next_doc_no') return { data: 'IN-2026-00001' };
  if (call.table === 'rpc:transition_work_entry') return { data: {} };
  if (call.table === 'sites') {
    return { data: { id: SITE, name: 'Site A', default_rate_paise: 150000 } };
  }
  if (call.table === 'site_income' && call.op === 'insert') {
    return { data: { id: 'income-1' } };
  }
  if (call.table === 'site_income') return { data: null };
  if (call.table === 'work_entries') {
    const id = call.filters.find((f) => f[1] === 'id')?.[2];
    if (id === MISSING) return { data: null };

    return {
      data: {
        id: GOOD,
        entry_no: 'W-1',
        status: 'PENDING_VERIFICATION',
        surveyor_id: ADMIN,
        created_by: ADMIN,
        site_id: SITE,
        work_date: '2026-09-01',
        surveyor: { name: 'Surveyor' },
        site: { name: 'Site A' },
      },
    };
  }
}

describe('bulkApproveWorkEntries on the shared helper', () => {
  it('returns done and failed, one audit entry per approved row', async () => {
    const { db, calls } = createFakeDb(responder);

    const result = await bulkApproveWorkEntries(db, admin, [GOOD, MISSING]);

    expect(result.done).toEqual([GOOD]);
    expect(result.failed).toHaveLength(1);
    expect(result.failed[0]).toMatchObject({ id: MISSING, code: 'NOT_FOUND' });

    const audits = calls.filter(
      (c) =>
        c.table === 'audit_logs' &&
        (c.payload as { action?: string }).action === 'WORK_APPROVED',
    );
    expect(audits).toHaveLength(1);
  });

  it('does not read the entry detail, so each row costs 3 fewer calls', async () => {
    const { db, calls } = createFakeDb(responder);

    await bulkApproveWorkEntries(db, admin, [GOOD]);

    expect(calls.some((c) => c.table === 'work_entry_versions')).toBe(false);
    // Reads the entry once (review check), not a second time for the detail.
    expect(calls.filter((c) => c.table === 'work_entries')).toHaveLength(1);
  });
});
