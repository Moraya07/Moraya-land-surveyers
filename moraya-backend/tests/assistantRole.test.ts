import { describe, expect, it } from 'vitest';

import { lookupEmployees } from '../src/modules/employees/repo';
import { employeeLookupQuerySchema } from '../src/modules/employees/schemas';
import {
  createWork,
  submitWork,
  updateWorkEntry,
} from '../src/modules/worker/service';
import type { AuthContext } from '../src/types/env';
import { createFakeDb, type FakeCall, type FakeResult } from './helpers/fakeDb';

const ME = '33333333-3333-4333-8333-333333333333';
const WORKER = '44444444-4444-4444-8444-444444444444';
const MAIN = '55555555-5555-4555-8555-555555555555';
const SUB = '66666666-6666-4666-8666-666666666666';
const SITE = '11111111-1111-4111-8111-111111111111';
const WORK_ID = '22222222-2222-4222-8222-222222222222';

const ROLE_OF: Record<string, string> = {
  [ME]: 'WORKER',
  [WORKER]: 'WORKER',
  [MAIN]: 'MAIN_ADMIN',
  [SUB]: 'SUB_ADMIN',
};

const auth = {
  employeeId: ME,
  name: 'Worker',
  role: 'WORKER',
  permissions: [],
} as unknown as AuthContext;

function workRow(assistantId: string | null) {
  return {
    id: WORK_ID,
    entry_no: 'WE-2026-00001',
    surveyor_id: ME,
    created_by: ME,
    site_id: SITE,
    assistant_id: assistantId,
    work_date: '2026-01-10',
    work_time: '09:30:00',
    remarks: null,
    status: 'CHANGES_REQUESTED',
    version: 2,
    review_reason: 'Fix',
    submitted_at: null,
    verified_at: null,
    verified_by: null,
    created_at: '2026-01-10T04:00:00Z',
    site: { id: SITE, name: 'Site A', client_name: 'Client' },
    surveyor: { id: ME, name: 'Me', employee_code: 'E1' },
    assistant: null,
    expense: null,
  };
}

/** The employee asked for is found by the `eq('id', ...)` filter. */
function employeeFor(call: FakeCall) {
  const idFilter = call.filters.find((f) => f[0] === 'eq' && f[1] === 'id');
  const id = String(idFilter?.[2] ?? '');
  return { id, status: 'ACTIVE', role: ROLE_OF[id] ?? 'WORKER' };
}

function responder(existingAssistant: string | null = null) {
  return (call: FakeCall): FakeResult | void => {
    if (call.table === 'rpc:next_doc_no') return { data: 'WE-2026-00001' };
    if (call.table === 'rpc:transition_work_entry') return { data: {} };
    if (call.table === 'sites') {
      return { data: { id: SITE, name: 'Site A', status: 'ACTIVE' } };
    }
    if (call.table === 'employees') return { data: employeeFor(call) };
    if (call.table === 'work_entries' && call.op === 'insert') {
      return { data: { id: WORK_ID } };
    }
    if (call.table === 'work_entries' && call.op === 'select') {
      return call.single ? { data: workRow(existingAssistant) } : { data: [] };
    }
    if (call.table === 'work_entry_versions') return { data: [] };
  };
}

const input = {
  siteId: SITE,
  workDate: '2026-01-10',
  workTime: '09:30',
};

describe('assistant must be a worker', () => {
  it.each([
    ['main admin', MAIN],
    ['sub admin', SUB],
  ])('create rejects a %s as assistant and saves nothing', async (_n, id) => {
    const { db, calls } = createFakeDb(responder());

    await expect(
      createWork(db, auth, { ...input, assistantId: id }),
    ).rejects.toMatchObject({
      status: 422,
      code: 'VALIDATION_ERROR',
      fieldErrors: { assistantId: [expect.stringContaining('worker')] },
    });

    expect(calls.some((c) => c.op === 'insert')).toBe(false);
    expect(calls.some((c) => c.table === 'rpc:transition_work_entry')).toBe(false);
  });

  it('create accepts a worker as assistant', async () => {
    const { db, calls } = createFakeDb(responder());

    await createWork(db, auth, { ...input, assistantId: WORKER });

    const insert = calls.find((c) => c.table === 'work_entries' && c.op === 'insert');
    expect(insert?.payload).toMatchObject({ assistant_id: WORKER });
  });

  it('admin adding work for someone cannot pick an admin as assistant', async () => {
    const { db } = createFakeDb(responder());
    const admin = {
      employeeId: MAIN,
      name: 'Admin',
      role: 'MAIN_ADMIN',
      permissions: [],
    } as unknown as AuthContext;

    await expect(
      createWork(db, admin, { ...input, surveyorId: WORKER, assistantId: SUB }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('edit rejects changing the assistant to an admin', async () => {
    const { db, calls } = createFakeDb(responder());

    await expect(
      updateWorkEntry(db, auth, WORK_ID, { assistantId: SUB }),
    ).rejects.toMatchObject({ status: 422 });

    expect(calls.some((c) => c.table === 'work_entries' && c.op === 'update')).toBe(false);
  });

  it('edit accepts changing the assistant to a worker', async () => {
    const { db, calls } = createFakeDb(responder(MAIN));

    await updateWorkEntry(db, auth, WORK_ID, { assistantId: WORKER });

    const update = calls.find((c) => c.table === 'work_entries' && c.op === 'update');
    expect(update?.payload).toMatchObject({ assistant_id: WORKER });
  });

  it('old entry with an admin assistant cannot be saved again unchanged', async () => {
    const { db, calls } = createFakeDb(responder(MAIN));

    await expect(
      updateWorkEntry(db, auth, WORK_ID, { remarks: 'only the note changed' }),
    ).rejects.toMatchObject({ status: 422 });

    expect(calls.some((c) => c.table === 'work_entries' && c.op === 'update')).toBe(false);
  });

  it('old entry with an admin assistant cannot be submitted until it is changed', async () => {
    const { db, calls } = createFakeDb(responder(MAIN));

    await expect(submitWork(db, auth, WORK_ID)).rejects.toMatchObject({ status: 422 });

    expect(calls.some((c) => c.table === 'rpc:transition_work_entry')).toBe(false);
  });

  it('old entry with a worker assistant can still be submitted', async () => {
    const { db, calls } = createFakeDb(responder(WORKER));

    await submitWork(db, auth, WORK_ID);

    expect(calls.some((c) => c.table === 'rpc:transition_work_entry')).toBe(true);
  });
});

describe('employee lookup role option', () => {
  it('filters to active workers when role=WORKER', async () => {
    const { db, calls } = createFakeDb(() => ({ data: [] }));

    await lookupEmployees(db, { role: 'WORKER' });

    const filters = calls[0]?.filters ?? [];
    expect(filters).toContainEqual(['eq', 'status', 'ACTIVE']);
    expect(filters).toContainEqual(['eq', 'role', 'WORKER']);
  });

  it('has no role filter by default (other pickers keep everyone)', async () => {
    const { db, calls } = createFakeDb(() => ({ data: [] }));

    await lookupEmployees(db);

    expect((calls[0]?.filters ?? []).some((f) => f[1] === 'role')).toBe(false);
  });

  it('query accepts a known role and rejects an unknown one', () => {
    expect(employeeLookupQuerySchema.safeParse({ role: 'WORKER' }).success).toBe(true);
    expect(employeeLookupQuerySchema.safeParse({}).success).toBe(true);
    expect(employeeLookupQuerySchema.safeParse({ role: 'BOSS' }).success).toBe(false);
  });
});
