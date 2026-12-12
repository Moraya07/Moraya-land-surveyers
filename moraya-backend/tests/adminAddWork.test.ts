import { describe, expect, it } from 'vitest';

import { createWork } from '../src/modules/worker/service';
import type { AuthContext } from '../src/types/env';
import { createFakeDb, type FakeCall, type FakeResult } from './helpers/fakeDb';

const ADMIN = '33333333-3333-4333-8333-333333333333';
const OTHER = '44444444-4444-4444-8444-444444444444';
const SITE = '11111111-1111-4111-8111-111111111111';
const WORK_ID = '22222222-2222-4222-8222-222222222222';

function authAs(role: AuthContext['role'], id = ADMIN) {
  return { employeeId: id, name: 'Me', role, permissions: [] } as unknown as AuthContext;
}

function row(surveyorId: string) {
  return {
    id: WORK_ID,
    entry_no: 'WE-2026-00001',
    surveyor_id: surveyorId,
    created_by: ADMIN,
    site_id: SITE,
    assistant_id: null,
    work_date: '2026-01-10',
    work_time: '09:30:00',
    remarks: null,
    status: 'PENDING_VERIFICATION',
    version: 2,
    review_reason: null,
    submitted_at: null,
    verified_at: null,
    verified_by: null,
    created_at: '2026-01-10T04:00:00Z',
    site: { id: SITE, name: 'Site A', client_name: 'Client' },
    surveyor: { id: surveyorId, name: 'Someone', employee_code: 'E1' },
    assistant: null,
    expense: null,
  };
}

function responder(otherStatus = 'ACTIVE') {
  return (call: FakeCall): FakeResult | void => {
    if (call.table === 'rpc:next_doc_no') return { data: 'WE-2026-00001' };
    if (call.table === 'rpc:transition_work_entry') return { data: {} };
    if (call.table === 'sites') {
      return { data: { id: SITE, name: 'Site A', status: 'ACTIVE' } };
    }
    if (call.table === 'employees') {
      return { data: { id: OTHER, status: otherStatus, role: 'WORKER' } };
    }
    if (call.table === 'work_entries' && call.op === 'insert') {
      return { data: { id: WORK_ID } };
    }
    if (call.table === 'work_entries' && call.op === 'select') {
      return call.single ? { data: row(OTHER) } : { data: [] };
    }
    if (call.table === 'work_entry_versions') return { data: [] };
  };
}

const input = {
  siteId: SITE,
  workDate: '2026-01-10',
  workTime: '09:30',
  expense: { amountPaise: 5000, categories: ['FOOD'] },
};

describe('admin adds a work entry', () => {
  it('records it for another employee and keeps the admin as creator', async () => {
    const { db, calls } = createFakeDb(responder());

    await createWork(db, authAs('SUB_ADMIN'), { ...input, surveyorId: OTHER });

    const insert = calls.find((c) => c.table === 'work_entries' && c.op === 'insert');
    expect(insert?.payload).toMatchObject({ surveyor_id: OTHER, created_by: ADMIN });

    const expense = calls.find((c) => c.table === 'expenses' && c.op === 'insert');
    expect(expense?.payload).toMatchObject({ employee_id: OTHER });

    // Submitted for approval like a worker's entry.
    expect(calls.some((c) => c.table === 'rpc:transition_work_entry')).toBe(true);
  });

  it('records it for the admin themselves when no worker is picked', async () => {
    const { db, calls } = createFakeDb(responder());

    await createWork(db, authAs('MAIN_ADMIN'), input);

    const insert = calls.find((c) => c.table === 'work_entries' && c.op === 'insert');
    expect(insert?.payload).toMatchObject({ surveyor_id: ADMIN, created_by: ADMIN });
  });

  it('refuses an inactive employee', async () => {
    const { db } = createFakeDb(responder('INACTIVE'));

    await expect(
      createWork(db, authAs('MAIN_ADMIN'), { ...input, surveyorId: OTHER }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('does not let a worker add work for someone else', async () => {
    const { db, calls } = createFakeDb(responder());

    await expect(
      createWork(db, authAs('WORKER'), { ...input, surveyorId: OTHER }),
    ).rejects.toMatchObject({ status: 403 });

    expect(calls.some((c) => c.op === 'insert')).toBe(false);
  });
});
