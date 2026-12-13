import { Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { describe, expect, it } from 'vitest';

import { AppError } from '../src/lib/errors';
import { editPendingWorkEntry } from '../src/modules/verification/editService';
import { verificationRoutes } from '../src/modules/verification/routes';
import type { AppEnv, AuthContext, Permission } from '../src/types/env';
import { createFakeDb, type FakeCall, type FakeResult } from './helpers/fakeDb';

const ADMIN = '33333333-3333-4333-8333-333333333333';
const WORKER = '44444444-4444-4444-8444-444444444444';
const OTHER_WORKER = '77777777-7777-4777-8777-777777777777';
const MAIN = '55555555-5555-4555-8555-555555555555';
const SITE = '11111111-1111-4111-8111-111111111111';
const SITE_2 = '99999999-9999-4999-8999-999999999999';
const WORK_ID = '22222222-2222-4222-8222-222222222222';

const ROLE_OF: Record<string, string> = {
  [ADMIN]: 'SUB_ADMIN',
  [WORKER]: 'WORKER',
  [OTHER_WORKER]: 'WORKER',
  [MAIN]: 'MAIN_ADMIN',
};

function authAs(role: AuthContext['role'], permissions: Permission[] = []) {
  return {
    userId: 'u1',
    employeeId: ADMIN,
    employeeCode: 'EMP002',
    name: 'Sub Admin',
    email: 'a@example.com',
    role,
    status: 'ACTIVE',
    permissions,
    salaryVisible: true,
  } as AuthContext;
}

function row(status = 'PENDING_VERIFICATION') {
  return {
    id: WORK_ID,
    entry_no: 'WE-2026-00001',
    surveyor_id: WORKER,
    created_by: WORKER,
    site_id: SITE,
    assistant_id: null,
    work_date: '2026-01-10',
    work_time: '09:30:00',
    remarks: 'old note',
    status,
    version: 2,
    review_reason: null,
    submitted_at: '2026-01-10T05:00:00Z',
    verified_by: null,
    verified_at: null,
    edited_by: null,
    edited_at: null,
    created_at: '2026-01-10T04:00:00Z',
    site: { id: SITE, name: 'Site A', client_name: 'Client' },
    surveyor: { id: WORKER, name: 'Worker', employee_code: 'E1' },
    assistant: null,
    expense: null,
    edited_by_emp: null,
  };
}

const EXPENSE = {
  id: 'ee111111-1111-4111-8111-111111111111',
  amount_paise: 5000,
  categories: ['FOOD'],
  status: 'PENDING_VERIFICATION',
};

function responder(opts: { status?: string; expense?: boolean; updated?: boolean } = {}) {
  return (call: FakeCall): FakeResult | void => {
    if (call.table === 'rpc:next_doc_no') return { data: 'EX-2026-00001' };
    if (call.table === 'sites') {
      return { data: { id: SITE, name: 'Site A', status: 'ACTIVE' } };
    }
    if (call.table === 'employees') {
      const id = String(call.filters.find((f) => f[0] === 'eq' && f[1] === 'id')?.[2] ?? '');
      if (call.filters.some((f) => f[0] === 'in')) return { data: [] };
      return { data: { id, name: 'X', status: 'ACTIVE', role: ROLE_OF[id] ?? 'WORKER' } };
    }
    if (call.table === 'expenses' && call.op === 'select') {
      return { data: opts.expense ? EXPENSE : null };
    }
    if (call.table === 'work_entries' && call.op === 'update') {
      return { data: opts.updated === false ? [] : [{ id: WORK_ID }] };
    }
    if (call.table === 'work_entries' && call.op === 'select') {
      return call.single ? { data: row(opts.status) } : { data: [] };
    }
    if (call.table === 'work_entry_versions') return { data: [] };
  };
}

const MUTATING_ELSEWHERE = ['site_income', 'rpc:transition_work_entry', 'sites'];

describe('admin edits a pending entry', () => {
  it('keeps the entry pending and records who edited it', async () => {
    const { db, calls } = createFakeDb(responder());

    await editPendingWorkEntry(db, authAs('SUB_ADMIN', ['verification']), WORK_ID, {
      remarks: 'fixed note',
    });

    const update = calls.find((c) => c.table === 'work_entries' && c.op === 'update');
    expect(update?.payload).toMatchObject({
      remarks: 'fixed note',
      edited_by: ADMIN,
    });
    expect(update?.payload).not.toHaveProperty('status');
    expect((update?.payload as Record<string, unknown>).edited_at).toEqual(expect.any(String));
    // Only a still-pending entry can be changed.
    expect(update?.filters).toContainEqual(['eq', 'status', 'PENDING_VERIFICATION']);
  });

  it('writes an audit row with old and new values', async () => {
    const { db, calls } = createFakeDb(responder());

    await editPendingWorkEntry(db, authAs('SUB_ADMIN', ['verification']), WORK_ID, {
      remarks: 'fixed note',
      workTime: '10:15',
    });

    const audit = calls.find((c) => c.table === 'audit_logs' && c.op === 'insert');
    const payload = JSON.stringify(audit?.payload);
    expect(payload).toContain('WORK_EDITED_BY_ADMIN');
    expect(payload).toContain('old note');
    expect(payload).toContain('fixed note');
    expect(payload).toContain('10:15');
  });

  it('changes no site numbers: no income, site or approval writes', async () => {
    const { db, calls } = createFakeDb(responder({ expense: true }));

    await editPendingWorkEntry(db, authAs('MAIN_ADMIN'), WORK_ID, {
      siteId: SITE_2,
      expense: { amountPaise: 9000, categories: ['TRAVEL'] },
    });

    for (const call of calls) {
      if (call.op === 'select') continue;
      expect(MUTATING_ELSEWHERE).not.toContain(call.table);
    }
    // The expense stays pending, with the new amount.
    const expense = calls.find((c) => c.table === 'expenses' && c.op === 'update');
    expect(expense?.payload).toMatchObject({
      amount_paise: 9000,
      categories: ['TRAVEL'],
      status: 'PENDING_VERIFICATION',
    });
  });

  it('adds an expense when there was none', async () => {
    const { db, calls } = createFakeDb(responder());

    await editPendingWorkEntry(db, authAs('MAIN_ADMIN'), WORK_ID, {
      expense: { amountPaise: 4000, categories: ['FOOD'] },
    });

    const insert = calls.find((c) => c.table === 'expenses' && c.op === 'insert');
    expect(insert?.payload).toMatchObject({
      work_entry_id: WORK_ID,
      amount_paise: 4000,
      status: 'PENDING_VERIFICATION',
      employee_id: WORKER,
    });
  });

  it('removes the expense when set to null', async () => {
    const { db, calls } = createFakeDb(responder({ expense: true }));

    await editPendingWorkEntry(db, authAs('MAIN_ADMIN'), WORK_ID, { expense: null });

    const expense = calls.find((c) => c.table === 'expenses' && c.op === 'update');
    expect(expense?.payload).toMatchObject({ status: 'CANCELLED' });
  });

  it('moves the expense to a new surveyor', async () => {
    const { db, calls } = createFakeDb(responder({ expense: true }));

    await editPendingWorkEntry(db, authAs('MAIN_ADMIN'), WORK_ID, {
      surveyorId: OTHER_WORKER,
    });

    const expense = calls.find((c) => c.table === 'expenses' && c.op === 'update');
    expect(expense?.payload).toMatchObject({ employee_id: OTHER_WORKER });
    const update = calls.find((c) => c.table === 'work_entries' && c.op === 'update');
    expect(update?.payload).toMatchObject({ surveyor_id: OTHER_WORKER });
  });

  it.each(['VERIFIED', 'REJECTED', 'CHANGES_REQUESTED', 'CANCELLED'])(
    'refuses an entry that is %s',
    async (status) => {
      const { db, calls } = createFakeDb(responder({ status }));

      await expect(
        editPendingWorkEntry(db, authAs('MAIN_ADMIN'), WORK_ID, { remarks: 'x' }),
      ).rejects.toMatchObject({ status: 409, code: 'INVALID_STATE' });

      expect(calls.some((c) => c.op === 'update' || c.op === 'insert')).toBe(false);
    },
  );

  it('does not show a draft', async () => {
    const { db } = createFakeDb(responder({ status: 'DRAFT' }));

    await expect(
      editPendingWorkEntry(db, authAs('MAIN_ADMIN'), WORK_ID, { remarks: 'x' }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('is refused if the entry was approved while saving', async () => {
    const { db } = createFakeDb(responder({ updated: false }));

    await expect(
      editPendingWorkEntry(db, authAs('MAIN_ADMIN'), WORK_ID, { remarks: 'x' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('rejects an admin as assistant (same rule as Add Work)', async () => {
    const { db, calls } = createFakeDb(responder());

    await expect(
      editPendingWorkEntry(db, authAs('MAIN_ADMIN'), WORK_ID, { assistantId: MAIN }),
    ).rejects.toMatchObject({ status: 422 });

    expect(calls.some((c) => c.op === 'update')).toBe(false);
  });

  it('rejects a future date and an empty edit', async () => {
    const { db } = createFakeDb(responder());

    await expect(
      editPendingWorkEntry(db, authAs('MAIN_ADMIN'), WORK_ID, { workDate: '2999-01-01' }),
    ).rejects.toMatchObject({ status: 422 });

    await expect(
      editPendingWorkEntry(db, authAs('MAIN_ADMIN'), WORK_ID, {}),
    ).rejects.toBeDefined();
  });
});

describe('PATCH /verification/:id/edit permission', () => {
  function appFor(auth: AuthContext) {
    const { db } = createFakeDb(responder());
    const app = new Hono<AppEnv>();

    app.use('*', async (c, next) => {
      c.set('auth', auth);
      c.set('db', db);
      await next();
    });
    app.onError((error, c) => {
      if (error instanceof AppError) {
        return c.json({ error: { code: error.code } }, error.status as ContentfulStatusCode);
      }
      return c.text('Unexpected error', 500);
    });
    app.route('/verification', verificationRoutes);
    return app;
  }

  const send = (app: Hono<AppEnv>) =>
    app.request(`/verification/${WORK_ID}/edit`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ remarks: 'fixed' }),
    });

  it('blocks a sub admin without the verification permission', async () => {
    const res = await send(appFor(authAs('SUB_ADMIN', ['work_expense_view'])));
    expect(res.status).toBe(403);
  });

  it('blocks a worker', async () => {
    const res = await send(appFor(authAs('WORKER')));
    expect(res.status).toBe(403);
  });

  it('allows a sub admin with the verification permission', async () => {
    const res = await send(appFor(authAs('SUB_ADMIN', ['verification'])));
    expect(res.status).toBe(200);
  });

  it('allows the main admin', async () => {
    const res = await send(appFor(authAs('MAIN_ADMIN')));
    expect(res.status).toBe(200);
  });
});
