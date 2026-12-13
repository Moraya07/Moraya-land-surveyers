import { describe, expect, it } from 'vitest';

import { approveWorkEntry } from '../src/modules/verification/service';
import type { AuthContext } from '../src/types/env';
import { createFakeDb, type FakeCall, type FakeResult } from './helpers/fakeDb';

const ME = '33333333-3333-4333-8333-333333333333';
const WORK_ID = '22222222-2222-4222-8222-222222222222';

function respond(call: FakeCall): FakeResult | void {
  if (call.table === 'work_entries' && call.op === 'select') {
    return {
      data: {
        id: WORK_ID,
        entry_no: 'WE-2026-00001',
        status: 'PENDING_VERIFICATION',
        surveyor_id: ME,
        created_by: ME,
        site_id: '11111111-1111-4111-8111-111111111111',
        work_date: '2026-01-10',
        surveyor: { name: 'Me' },
        site: { name: 'Site A' },
      },
    };
  }
  if (call.table === 'rpc:transition_work_entry') return { data: {} };
  return { data: [] };
}

describe('admin approves their own entry', () => {
  for (const role of ['MAIN_ADMIN', 'SUB_ADMIN'] as const) {
    it(`${role} is not blocked`, async () => {
      const { db, calls } = createFakeDb(respond);
      const auth = {
        employeeId: ME,
        name: 'Me',
        role,
        permissions: ['verification'],
      } as unknown as AuthContext;

      await approveWorkEntry(db, auth, WORK_ID).catch((e: unknown) => {
        // Later steps (re-reading the detail) may need more fake data;
        // the point is that the approval itself was sent, not refused.
        expect((e as { code?: string }).code).not.toBe('SELF_VERIFY');
      });

      expect(
        calls.some((c) => c.table === 'rpc:transition_work_entry'),
      ).toBe(true);
    });
  }
});
