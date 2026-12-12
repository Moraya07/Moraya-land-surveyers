import { describe, expect, it } from 'vitest';

import { AppError } from '../src/lib/errors';
import {
  toHHMM,
  updateWorkEntry,
} from '../src/modules/worker/service';
import type { AuthContext } from '../src/types/env';
import {
  createFakeDb,
  type FakeCall,
  type FakeResult,
} from './helpers/fakeDb';

const ME = '33333333-3333-4333-8333-333333333333';
const SITE = '11111111-1111-4111-8111-111111111111';
const WORK_ID = '22222222-2222-4222-8222-222222222222';

const auth = { employeeId: ME, name: 'Worker' } as unknown as AuthContext;

function workRow(status: string, expense: unknown) {
  return {
    id: WORK_ID,
    entry_no: 'WE-2026-00001',
    surveyor_id: ME,
    created_by: ME,
    site_id: SITE,
    assistant_id: null,
    work_date: '2026-01-10',
    // Postgres returns time as HH:MM:SS.
    work_time: '09:30:00',
    remarks: null,
    status,
    version: 2,
    review_reason: 'Please fix the amount',
    submitted_at: null,
    verified_at: null,
    verified_by: null,
    created_at: '2026-01-10T04:00:00Z',
    site: { id: SITE, name: 'Site A', client_name: 'Client' },
    surveyor: { id: ME, name: 'Worker', employee_code: 'E1' },
    assistant: null,
    expense,
  };
}

const existingExpense = {
  id: 'exp-1',
  expense_no: 'EX-2026-00001',
  amount_paise: 1000,
  category: 'TRAVEL',
  status: 'CHANGES_REQUESTED',
};

function responder(expenseRow: unknown, status = 'CHANGES_REQUESTED') {
  return (call: FakeCall): FakeResult | void => {
    if (call.table === 'rpc:next_doc_no') {
      return { data: 'EX-2026-00002' };
    }

    if (call.table === 'work_entries' && call.op === 'select') {
      return call.single
        ? { data: workRow(status, expenseRow) }
        : { data: [] }; // duplicate check finds nothing
    }

    if (call.table === 'sites') {
      return { data: { id: SITE, name: 'Site A', status: 'ACTIVE' } };
    }

    if (call.table === 'expenses' && call.op === 'select') {
      return { data: expenseRow };
    }

    if (call.table === 'work_entry_versions') {
      return { data: [] };
    }
  };
}

describe('toHHMM', () => {
  it('cuts seconds off Postgres time values', () => {
    expect(toHHMM('09:30:00')).toBe('09:30');
    expect(toHHMM('09:30')).toBe('09:30');
    expect(toHHMM(null)).toBe('');
  });
});

describe('worker edits an entry after the admin asked for changes', () => {
  it('updates the existing expense (never upserts without expense_no)', async () => {
    const { db, calls } = createFakeDb(responder(existingExpense));

    await updateWorkEntry(db, auth, WORK_ID, {
      expense: { amountPaise: 5000, category: 'FOOD' },
    });

    expect(calls.some((c) => c.op === 'upsert')).toBe(false);

    const expenseUpdate = calls.find(
      (c) => c.table === 'expenses' && c.op === 'update',
    );

    expect(expenseUpdate).toBeDefined();
    expect(expenseUpdate?.payload).toMatchObject({
      amount_paise: 5000,
      category: 'FOOD',
      status: 'CHANGES_REQUESTED',
    });
    expect(expenseUpdate?.filters).toContainEqual(['eq', 'id', 'exp-1']);
    expect(
      calls.some((c) => c.table === 'expenses' && c.op === 'insert'),
    ).toBe(false);
  });

  it('keeps the work time as HH:MM when it is not edited', async () => {
    const { db, calls } = createFakeDb(responder(existingExpense));

    await updateWorkEntry(db, auth, WORK_ID, { remarks: 'Fixed' });

    const workUpdate = calls.find(
      (c) => c.table === 'work_entries' && c.op === 'update',
    );

    expect(workUpdate?.payload).toMatchObject({
      work_time: '09:30',
      remarks: 'Fixed',
    });
  });

  it('inserts a new expense with an expense_no when the entry has none', async () => {
    const { db, calls } = createFakeDb(responder(null));

    await updateWorkEntry(db, auth, WORK_ID, {
      expense: { amountPaise: 2500, category: 'TRAVEL' },
    });

    const insert = calls.find(
      (c) => c.table === 'expenses' && c.op === 'insert',
    );

    expect(insert?.payload).toMatchObject({
      expense_no: 'EX-2026-00002',
      work_entry_id: WORK_ID,
      amount_paise: 2500,
    });
    expect(calls.some((c) => c.op === 'upsert')).toBe(false);
  });

  it('writes the expense before the work row (no half-saved entry)', async () => {
    const { db, calls } = createFakeDb(responder(existingExpense));

    await updateWorkEntry(db, auth, WORK_ID, {
      expense: { amountPaise: 5000, category: 'FOOD' },
    });

    const writes = calls
      .filter((c) => c.op === 'update')
      .map((c) => c.table);

    expect(writes.indexOf('expenses')).toBeLessThan(
      writes.indexOf('work_entries'),
    );
  });

  it('returns a clear error, not a crash, when the expense write fails', async () => {
    const respond = responder(existingExpense);
    const { db } = createFakeDb((call) => {
      if (call.table === 'expenses' && call.op === 'update') {
        return {
          error: { message: 'null value in column', code: '23502' },
        };
      }

      return respond(call);
    });

    await expect(
      updateWorkEntry(db, auth, WORK_ID, {
        expense: { amountPaise: 5000, category: 'FOOD' },
      }),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('refuses to edit a pending entry', async () => {
    const { db } = createFakeDb(
      responder(existingExpense, 'PENDING_VERIFICATION'),
    );

    await expect(
      updateWorkEntry(db, auth, WORK_ID, { remarks: 'x' }),
    ).rejects.toMatchObject({ code: 'LOCKED' });
  });
});
