import { describe, expect, it } from 'vitest';
import type { SalaryDto, SalaryStatus } from '../api/types';
import { actionAmount, collectOpen, eligibleFor, isOpen } from './salaryBulk';

const row = (id: string, status: SalaryStatus = 'PENDING') =>
  ({ id, status, amountPaise: 100, paidAmountPaise: 30, pendingPaise: 70 }) as SalaryDto;

const all = (['PENDING', 'PARTIALLY_PAID', 'PAID', 'CANCELLED'] as const).map((s) => row(s, s));

describe('eligibleFor and actionAmount', () => {
  it('picks the records each action can change', () => {
    const picked = (action: 'PAID' | 'PENDING' | 'CANCEL') =>
      eligibleFor(action, all).map((r) => r.id);

    expect(picked('PAID')).toEqual(['PENDING', 'PARTIALLY_PAID']);
    expect(picked('PENDING')).toEqual(['PARTIALLY_PAID', 'PAID']);
    expect(picked('CANCEL')).toEqual(['PENDING', 'PARTIALLY_PAID', 'PAID']);
    expect(all.map(isOpen)).toEqual([true, true, true, false]);
  });

  it('adds the money each action touches', () => {
    const rows = [row('a'), row('b')];
    expect(actionAmount('PAID', rows)).toBe(140);
    expect(actionAmount('PENDING', rows)).toBe(60);
    expect(actionAmount('CANCEL', rows)).toBe(200);
  });
});

describe('collectOpen', () => {
  function source(totals: Partial<Record<SalaryStatus, number>>) {
    const calls: string[] = [];
    const fetchPage = async (status: SalaryStatus, page: number) => {
      calls.push(`${status}:${page}`);
      const total = totals[status] ?? 0;
      const start = (page - 1) * 100;
      const size = Math.max(0, Math.min(100, total - start));
      return {
        data: Array.from({ length: size }, (_, i) => row(`${status}-${start + i}`, status)),
        meta: { total },
      };
    };
    return { calls, fetchPage };
  }

  it('reads every page of each status', async () => {
    const { calls, fetchPage } = source({ PENDING: 150, PARTIALLY_PAID: 2 });
    const rows = await collectOpen('', fetchPage);

    expect(rows).toHaveLength(152);
    expect(calls).toEqual(['PENDING:1', 'PENDING:2', 'PARTIALLY_PAID:1', 'PAID:1']);
  });

  it('follows the status filter', async () => {
    const one = source({ PENDING: 3, PARTIALLY_PAID: 2 });
    expect(await collectOpen('PARTIALLY_PAID', one.fetchPage)).toHaveLength(2);

    const cancelled = source({ PENDING: 3 });
    expect(await collectOpen('CANCELLED', cancelled.fetchPage)).toEqual([]);
    expect(cancelled.calls).toEqual([]);
  });
});
