import { describe, expect, it } from 'vitest';

import { BULK_BATCH_SIZE } from '../src/lib/bulk';
import {
  bulkApproveSchema,
  bulkReviewSchema,
} from '../src/modules/verification/schemas';
import { bulkReviewWorkEntries } from '../src/modules/verification/service';
import type { AuthContext } from '../src/types/env';
import { createFakeDb, type FakeCall, type FakeResult } from './helpers/fakeDb';

const ADMIN = '33333333-3333-4333-8333-333333333333';
const SITE = '11111111-1111-4111-8111-111111111111';
const ids = [1, 2, 3, 4, 5].map((n) => `${n}0000000-0000-4000-8000-00000000000${n}`);

const admin = {
  employeeId: ADMIN,
  name: 'Admin',
  role: 'MAIN_ADMIN',
  permissions: ['verification'],
} as unknown as AuthContext;

/** Entries whose id is in `missing` do not exist; those in `done` are already approved. */
function responder(opts: { missing?: string[]; alreadyApproved?: string[] } = {}) {
  return (call: FakeCall): FakeResult | void => {
    if (call.table === 'rpc:next_doc_no') return { data: 'IN-2026-00001' };
    if (call.table === 'rpc:transition_work_entry') return { data: {} };
    if (call.table === 'sites') {
      return { data: { id: SITE, name: 'Site A', default_rate_paise: 150000 } };
    }
    if (call.table === 'site_income' && call.op === 'insert') {
      return { data: { id: 'inc-1' } };
    }
    if (call.table === 'work_entries') {
      const id = String(call.filters.find((f) => f[1] === 'id')?.[2]);
      if (opts.missing?.includes(id)) return { data: null };

      return {
        data: {
          id,
          entry_no: `WE-${id.slice(0, 1)}`,
          status: opts.alreadyApproved?.includes(id)
            ? 'VERIFIED'
            : 'PENDING_VERIFICATION',
          surveyor_id: ADMIN,
          created_by: ADMIN,
          site_id: SITE,
          work_date: '2026-01-10',
          surveyor: { name: 'Worker' },
          site: { name: 'Site A' },
        },
      };
    }
  };
}

const audits = (calls: FakeCall[], action: string) =>
  calls.filter(
    (c) =>
      c.table === 'audit_logs' &&
      (c.payload as { action?: string }).action === action,
  );

const incomeWrites = (calls: FakeCall[]) =>
  calls.filter((c) => c.table === 'site_income' && c.op !== 'select');

describe('bulkReviewSchema', () => {
  const base = { ids: [ids[0]!, ids[1]!] };

  it('accepts approve without a reason', () => {
    expect(bulkReviewSchema.safeParse({ ...base, action: 'APPROVE' }).success).toBe(true);
  });

  it('requires a reason of 5 to 500 characters for reject and request changes', () => {
    for (const action of ['REJECT', 'REQUEST_CHANGES']) {
      expect(bulkReviewSchema.safeParse({ ...base, action }).success).toBe(false);
      expect(bulkReviewSchema.safeParse({ ...base, action, reason: '  abc ' }).success).toBe(false);
      expect(bulkReviewSchema.safeParse({ ...base, action, reason: 'x'.repeat(501) }).success).toBe(false);
      expect(bulkReviewSchema.safeParse({ ...base, action, reason: 'Wrong site' }).success).toBe(true);
    }
  });

  it('rejects duplicate ids, empty lists, bad ids and too many ids', () => {
    const ok = { action: 'APPROVE' };
    expect(bulkReviewSchema.safeParse({ ...ok, ids: [ids[0], ids[0]] }).success).toBe(false);
    expect(bulkReviewSchema.safeParse({ ...ok, ids: [] }).success).toBe(false);
    expect(bulkReviewSchema.safeParse({ ...ok, ids: ['nope'] }).success).toBe(false);

    const many = Array.from(
      { length: BULK_BATCH_SIZE + 1 },
      (_, i) => `${i + 1}0000000-0000-4000-8000-0000000000${String(i + 1).padStart(2, '0')}`,
    );
    expect(bulkReviewSchema.safeParse({ ...ok, ids: many }).success).toBe(false);
  });

  it('rejects an unknown action', () => {
    expect(bulkReviewSchema.safeParse({ ...base, action: 'CANCEL', reason: 'Because' }).success).toBe(false);
  });

  it('bulk approve now allows the same batch size', () => {
    expect(bulkApproveSchema.safeParse({ ids }).success).toBe(true);
    expect(bulkApproveSchema.safeParse({ ids: [...ids, ids[0]] }).success).toBe(false);
  });
});

describe('bulkReviewWorkEntries', () => {
  it('approves every entry and writes one audit entry per row', async () => {
    const { db, calls } = createFakeDb(responder());

    const result = await bulkReviewWorkEntries(db, admin, ids, 'APPROVE', null);

    expect(result.done).toEqual(ids);
    expect(result.failed).toEqual([]);
    expect(audits(calls, 'WORK_APPROVED')).toHaveLength(ids.length);
  });

  it('creates the visit income only on approval', async () => {
    const { db, calls } = createFakeDb(responder());

    await bulkReviewWorkEntries(db, admin, ids.slice(0, 2), 'APPROVE', null);

    expect(
      calls.filter((c) => c.table === 'site_income' && c.op === 'insert'),
    ).toHaveLength(2);
  });

  it('rejects with the same reason on every row and cancels (never creates) the income', async () => {
    const { db, calls } = createFakeDb(responder());

    const result = await bulkReviewWorkEntries(db, admin, ids.slice(0, 3), 'REJECT', 'Wrong site');

    expect(result.done).toHaveLength(3);

    const rejects = audits(calls, 'WORK_REJECTED');
    expect(rejects).toHaveLength(3);
    for (const a of rejects) {
      expect((a.payload as { reason: string }).reason).toBe('Wrong site');
    }

    const transitions = calls.filter((c) => c.table === 'rpc:transition_work_entry');
    expect(transitions.map((c) => (c.payload as { p_action: string }).p_action)).toEqual([
      'REJECT', 'REJECT', 'REJECT',
    ]);

    const writes = incomeWrites(calls);
    expect(writes).toHaveLength(3);
    expect(writes.every((c) => c.op === 'update')).toBe(true);
    expect(writes[0]?.payload).toMatchObject({ status: 'CANCELLED' });
    expect(writes[0]?.filters).toContainEqual(['eq', 'status', 'PENDING']);
  });

  it('request changes sends the reason and leaves income alone', async () => {
    const { db, calls } = createFakeDb(responder());

    const result = await bulkReviewWorkEntries(
      db, admin, ids.slice(0, 2), 'REQUEST_CHANGES', 'Fix the date',
    );

    expect(result.done).toHaveLength(2);
    expect(audits(calls, 'WORK_CHANGES_REQUESTED')).toHaveLength(2);
    expect(calls.filter((c) => c.table === 'site_income')).toHaveLength(0);

    const transition = calls.find((c) => c.table === 'rpc:transition_work_entry');
    expect(transition?.payload).toMatchObject({
      p_action: 'REQUEST_CHANGES',
      p_reason: 'Fix the date',
    });
  });

  it('reports failures (missing, not pending) and still does the rest', async () => {
    const { db, calls } = createFakeDb(
      responder({ missing: [ids[1]!], alreadyApproved: [ids[3]!] }),
    );

    const result = await bulkReviewWorkEntries(db, admin, ids, 'APPROVE', null);

    expect(result.done).toEqual([ids[0], ids[2], ids[4]]);
    expect(result.failed.map((f) => [f.id, f.code])).toEqual([
      [ids[1], 'NOT_FOUND'],
      [ids[3], 'INVALID_STATE'],
    ]);
    expect(audits(calls, 'WORK_APPROVED')).toHaveLength(3);
    // The entry that was not pending made no income.
    expect(
      calls.filter((c) => c.table === 'site_income' && c.op === 'insert'),
    ).toHaveLength(3);
  });

  it('does not use the reason on approve', async () => {
    const { db, calls } = createFakeDb(responder());

    await bulkReviewWorkEntries(db, admin, [ids[0]!], 'APPROVE', 'ignored');

    const transition = calls.find((c) => c.table === 'rpc:transition_work_entry');
    expect((transition?.payload as { p_reason: unknown }).p_reason).toBeNull();
  });

  // Admins may review their own entries (migration 19), so a bulk action does
  // not skip them. In this fixture every entry belongs to the admin.
  it('does not skip the admin\'s own entries (self review is allowed)', async () => {
    const { db, calls } = createFakeDb(responder());

    const approved = await bulkReviewWorkEntries(
      db, admin, ids.slice(0, 2), 'APPROVE', null,
    );
    const rejected = await bulkReviewWorkEntries(
      db, admin, ids.slice(2, 4), 'REJECT', 'Wrong site selected',
    );

    expect(approved.failed).toEqual([]);
    expect(rejected.failed).toEqual([]);
    expect(approved.done).toHaveLength(2);
    expect(rejected.done).toHaveLength(2);
    expect(audits(calls, 'WORK_APPROVED')).toHaveLength(2);
  });
});
