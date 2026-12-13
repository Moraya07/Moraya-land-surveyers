import { describe, expect, it } from 'vitest';

import { getSiteSummary } from '../src/modules/sites/service';
import type { AuthContext } from '../src/types/env';
import { createFakeDb, type FakeCall, type FakeResult } from './helpers/fakeDb';

const SITE = '11111111-1111-4111-8111-111111111111';

const admin = {
  employeeId: '33333333-3333-4333-8333-333333333333',
  name: 'Admin',
  role: 'MAIN_ADMIN',
  permissions: [],
} as unknown as AuthContext;

function respond(call: FakeCall): FakeResult | void {
  if (call.table === 'sites') {
    return { data: { id: SITE, name: 'Site A', status: 'ACTIVE' } };
  }
  if (call.table === 'site_income') {
    const pending = call.filters.some((f) => f[0] === 'in');
    return pending
      ? { data: [{ amount_paise: 150000, received_paise: 50000, status: 'PARTIALLY_RECEIVED' }] }
      : { data: [{ received_paise: 50000, status: 'PARTIALLY_RECEIVED' }] };
  }
  return { data: [] };
}

describe('site summary follows approval', () => {
  it('counts visits and expense from approved entries only', async () => {
    const { db, calls } = createFakeDb(respond);

    await getSiteSummary(db, admin, SITE);

    const has = (table: string, statuses: unknown) =>
      calls.some(
        (c) =>
          c.table === table &&
          c.filters.some(
            (f) =>
              (f[0] === 'eq' && f[1] === 'status' && f[2] === statuses) ||
              (f[0] === 'in' &&
                f[1] === 'status' &&
                JSON.stringify(f[2]) === JSON.stringify(statuses)),
          ),
      );

    // visits + expense: approved only
    expect(has('work_entries', 'VERIFIED')).toBe(true);
    expect(has('expenses', 'VERIFIED')).toBe(true);
    // pending (not approved) work and expense stay separate, as before
    expect(has('work_entries', ['PENDING_VERIFICATION', 'CHANGES_REQUESTED'])).toBe(true);
    expect(has('expenses', ['PENDING_VERIFICATION', 'CHANGES_REQUESTED'])).toBe(true);
  });

  it('pending income is the part of the income not yet received', async () => {
    const { db } = createFakeDb(respond);

    const summary = (await getSiteSummary(db, admin, SITE)) as {
      pending: { incomePaise: number };
    };

    expect(summary.pending.incomePaise).toBe(100000);
  });
});
