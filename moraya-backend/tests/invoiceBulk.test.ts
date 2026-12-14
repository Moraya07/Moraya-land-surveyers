import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';

import { BULK_BATCH_SIZE } from '../src/lib/bulk';
import { onError } from '../src/middleware/errorHandler';
import { invoicesRoutes } from '../src/modules/invoices/routes';
import {
  bulkCancelInvoiceSchema,
  bulkIssueInvoiceSchema,
} from '../src/modules/invoices/schemas';
import {
  bulkCancelInvoices,
  bulkIssueInvoices,
} from '../src/modules/invoices/service';
import type { AppEnv, AuthContext } from '../src/types/env';
import { createFakeDb, type FakeCall, type FakeResult } from './helpers/fakeDb';

const ids = [1, 2, 3, 4, 5].map(
  (n) => `${n}0000000-0000-4000-8000-00000000000${n}`,
);
const REASON = 'Raised by mistake';

const admin = {
  employeeId: '33333333-3333-4333-8333-333333333333',
  name: 'Admin',
  role: 'MAIN_ADMIN',
  permissions: ['billing_management'],
} as unknown as AuthContext;

interface Row {
  status: string;
  paid?: number;
  total?: number;
  items?: boolean;
}

/**
 * A small invoice table. Ids that are not listed do not exist. The issue_invoice
 * function is imitated: it gives the next number each time it is called.
 */
function invoiceDb(rows: Record<string, Row>) {
  const numbers: string[] = [];
  const state = new Map<string, { status: string; invoiceNo: string | null; cancelReason: string | null }>();
  let counter = 0;

  const current = (id: string) => {
    const base = rows[id]!;
    const changed = state.get(id);

    return {
      id,
      invoice_no: changed?.invoiceNo ?? null,
      fy: changed?.invoiceNo ? '2026/27' : null,
      client_name: 'Client',
      site_id: 's1',
      invoice_date: '2026-04-10',
      period_from: null,
      period_to: null,
      status: changed?.status ?? base.status,
      total_paise: base.total ?? 100000,
      paid_paise: base.paid ?? 0,
      amount_in_words: 'One thousand',
      remarks: null,
      cancel_reason: changed?.cancelReason ?? null,
      issued_at: null,
      created_at: '2026-04-10T00:00:00Z',
      updated_at: '2026-04-10T00:00:00Z',
      site: { id: 's1', name: 'Site A', location: 'Pune', client_name: 'Client', default_rate_paise: null },
      items: base.items === false
        ? []
        : [{ line_no: 1, description: 'Visit', quantity: 1, unit: 'VISIT', rate_paise: 100000, amount_paise: 100000 }],
      visit_dates: [],
    };
  };

  const made = createFakeDb((call: FakeCall): FakeResult | void => {
    if (call.table === 'rpc:issue_invoice') {
      const id = String((call.payload as { p_invoice_id: string }).p_invoice_id);
      counter += 1;
      const invoiceNo = `2026/27/MS ${counter}`;
      numbers.push(id);
      state.set(id, { status: 'ISSUED', invoiceNo, cancelReason: null });
      return { data: {} };
    }

    if (call.table !== 'invoices') return;

    if (call.op === 'update') {
      const id = String(call.filters.find((f) => f[0] === 'eq' && f[1] === 'id')?.[2]);
      const row = rows[id];
      const status = state.get(id)?.status ?? row?.status;

      if (!row || !['DRAFT', 'ISSUED'].includes(String(status)) || (row.paid ?? 0) !== 0) {
        return { data: null };
      }

      state.set(id, {
        status: 'CANCELLED',
        invoiceNo: state.get(id)?.invoiceNo ?? null,
        cancelReason: (call.payload as { cancel_reason: string }).cancel_reason,
      });
      return { data: { id } };
    }

    const id = String(call.filters.find((f) => f[0] === 'eq' && f[1] === 'id')?.[2]);
    if (!rows[id]) return { data: null };

    return { data: current(id) };
  });

  return { ...made, numbers, state };
}

const audits = (calls: FakeCall[]) => calls.filter((c) => c.table === 'audit_logs');
const issues = (calls: FakeCall[]) => calls.filter((c) => c.table === 'rpc:issue_invoice');

describe('bulk schemas', () => {
  it('bulk-issue needs 1 to the batch size of unique ids', () => {
    expect(ids).toHaveLength(BULK_BATCH_SIZE);
    expect(bulkIssueInvoiceSchema.safeParse({ ids }).success).toBe(true);
    expect(bulkIssueInvoiceSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(bulkIssueInvoiceSchema.safeParse({ ids: [ids[0], ids[0]] }).success).toBe(false);
    expect(
      bulkIssueInvoiceSchema.safeParse({ ids: [...ids, '60000000-0000-4000-8000-000000000006'] }).success,
    ).toBe(false);
    expect(bulkIssueInvoiceSchema.safeParse({ ids: ['nope'] }).success).toBe(false);
  });

  it('bulk-cancel needs a reason of 5 to 300 characters', () => {
    const valid = (patch: object) =>
      bulkCancelInvoiceSchema.safeParse({ ids: [ids[0]], reason: REASON, ...patch }).success;

    expect(valid({})).toBe(true);
    expect(valid({ reason: undefined })).toBe(false);
    expect(valid({ reason: ' abc ' })).toBe(false);
    expect(valid({ reason: 'x'.repeat(301) })).toBe(false);
    expect(valid({ ids: [ids[0], ids[0]] })).toBe(false);
  });
});

describe('bulkIssueInvoices', () => {
  it('issues only drafts, in the order sent, with sequential numbers and one audit entry each', async () => {
    const { db, calls, numbers, state } = invoiceDb({
      [ids[0]!]: { status: 'DRAFT' },
      [ids[1]!]: { status: 'DRAFT' },
      [ids[2]!]: { status: 'DRAFT' },
    });

    // Sent in a different order from the ids list on purpose.
    const order = [ids[2]!, ids[0]!, ids[1]!];
    const result = await bulkIssueInvoices(db, admin, order);

    expect(result).toEqual({ done: order, failed: [] });
    expect(numbers).toEqual(order);
    expect(order.map((id) => state.get(id)?.invoiceNo)).toEqual([
      '2026/27/MS 1',
      '2026/27/MS 2',
      '2026/27/MS 3',
    ]);
    expect(audits(calls)).toHaveLength(3);
    expect(audits(calls)[0]?.payload).toMatchObject({
      action: 'INVOICE_ISSUED',
      entity_id: order[0],
      new_value: { status: 'ISSUED', invoiceNo: '2026/27/MS 1' },
    });
  });

  it('skips issued, cancelled, empty and missing invoices and still does the rest', async () => {
    const { db, calls, numbers } = invoiceDb({
      [ids[0]!]: { status: 'ISSUED' },
      [ids[1]!]: { status: 'CANCELLED' },
      [ids[2]!]: { status: 'DRAFT', items: false },
      [ids[4]!]: { status: 'DRAFT' },
    });

    const result = await bulkIssueInvoices(db, admin, ids);

    expect(result.done).toEqual([ids[4]]);
    expect(result.failed.map((f) => [f.id, f.code])).toEqual([
      [ids[0], 'LOCKED'],
      [ids[1], 'LOCKED'],
      [ids[2], 'VALIDATION_ERROR'],
      [ids[3], 'NOT_FOUND'],
    ]);
    expect(numbers).toEqual([ids[4]]);
    expect(issues(calls)).toHaveLength(1);
    expect(audits(calls)).toHaveLength(1);
  });
});

describe('bulkCancelInvoices', () => {
  it('cancels drafts and unpaid issued invoices with the reason, one audit entry each', async () => {
    const { db, calls, state } = invoiceDb({
      [ids[0]!]: { status: 'DRAFT' },
      [ids[1]!]: { status: 'ISSUED' },
    });

    const result = await bulkCancelInvoices(db, admin, ids.slice(0, 2), REASON);

    expect(result).toEqual({ done: ids.slice(0, 2), failed: [] });
    expect(state.get(ids[0]!)?.cancelReason).toBe(REASON);
    expect(audits(calls)).toHaveLength(2);
    expect(audits(calls)[1]?.payload).toMatchObject({
      action: 'INVOICE_CANCELLED',
      reason: REASON,
      old_value: { status: 'ISSUED' },
      new_value: { status: 'CANCELLED' },
    });
  });

  it('skips cancelled, paid, part-paid and missing invoices and does the rest', async () => {
    const { db, calls } = invoiceDb({
      [ids[0]!]: { status: 'CANCELLED' },
      [ids[1]!]: { status: 'PAID', paid: 100000 },
      [ids[2]!]: { status: 'PARTIALLY_PAID', paid: 40000 },
      [ids[4]!]: { status: 'DRAFT' },
    });

    const result = await bulkCancelInvoices(db, admin, ids, REASON);

    expect(result.done).toEqual([ids[4]]);
    expect(result.failed.map((f) => [f.id, f.code])).toEqual([
      [ids[0], 'INVALID_STATE'],
      [ids[1], 'INVALID_STATE'],
      [ids[2], 'INVALID_STATE'],
      [ids[3], 'NOT_FOUND'],
    ]);
    expect(audits(calls)).toHaveLength(1);
  });
});

describe('POST /bulk-issue and /bulk-cancel', () => {
  async function send(path: string, permissions: string[], body: object) {
    const { db, calls } = invoiceDb({ [ids[0]!]: { status: 'DRAFT' } });
    const app = new Hono<AppEnv>();
    app.use('*', async (c, next) => {
      c.set('db', db);
      c.set('auth', { ...admin, role: 'SUB_ADMIN', permissions } as AuthContext);
      await next();
    });
    app.route('/', invoicesRoutes);
    app.onError(onError);

    const response = await app.request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

    return { response, calls };
  }

  it('need the billing_management permission', async () => {
    const denied = await send('/bulk-issue', [], { ids: [ids[0]] });
    expect(denied.response.status).toBe(403);
    expect(denied.calls).toHaveLength(0);

    const issued = await send('/bulk-issue', ['billing_management'], { ids: [ids[0]] });
    expect(issued.response.status).toBe(200);
    expect(await issued.response.json()).toMatchObject({ data: { done: [ids[0]], failed: [] } });

    const cancelled = await send('/bulk-cancel', ['billing_management'], {
      ids: [ids[0]],
      reason: REASON,
    });
    expect(cancelled.response.status).toBe(200);
  });

  it('refuses a cancel without a reason before touching the database', async () => {
    const { response, calls } = await send('/bulk-cancel', ['billing_management'], { ids: [ids[0]] });

    expect(response.status).toBe(422);
    expect(calls).toHaveLength(0);
  });
});
