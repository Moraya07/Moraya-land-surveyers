import { describe, expect, it } from 'vitest';
import type { IncomeListItem, IncomeStatus } from '../api/types';
import { canReceive, collectReceivable, totalToReceive } from './incomeBulk';

const row = (id: string, status: IncomeStatus, invoiceId: string | null = null) =>
  ({ id, status, invoiceId, amountPaise: 100, receivedPaise: 40 }) as IncomeListItem;

describe('canReceive and totalToReceive', () => {
  it('allows pending and partly received records without an invoice', () => {
    expect(canReceive(row('a', 'PENDING'))).toBe(true);
    expect(canReceive(row('b', 'PARTIALLY_RECEIVED'))).toBe(true);
    expect(canReceive(row('c', 'RECEIVED'))).toBe(false);
    expect(canReceive(row('d', 'CANCELLED'))).toBe(false);
    expect(canReceive(row('e', 'PENDING', 'inv'))).toBe(false);
  });

  it('adds what is still to be received', () => {
    expect(totalToReceive([row('a', 'PENDING'), row('b', 'PENDING')])).toBe(120);
  });
});

describe('collectReceivable', () => {
  it('reads every page and leaves out invoice-linked records', async () => {
    const calls: string[] = [];
    const found = await collectReceivable('', async (status, page) => {
      calls.push(`${status}:${page}`);
      const data = status === 'PENDING'
        ? [row(`p${page}`, status), row(`linked${page}`, status, 'inv')]
        : [];
      return { data, meta: { total: status === 'PENDING' ? 150 : 0 } };
    });

    expect(calls).toEqual(['PENDING:1', 'PENDING:2', 'PARTIALLY_RECEIVED:1']);
    expect(found.map((r) => r.id)).toEqual(['p1', 'p2']);
  });

  it('reads nothing under a received filter', async () => {
    const found = await collectReceivable('RECEIVED', async () => {
      throw new Error('should not be called');
    });
    expect(found).toEqual([]);
  });
});
