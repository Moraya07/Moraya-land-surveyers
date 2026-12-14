import { describe, expect, it } from 'vitest';
import type { SalaryDto, SalaryStatus } from '../api/types';
import en from '../i18n/en/bulkExtras';
import mr from '../i18n/mr/bulkExtras';
import { BULK_BATCH_SIZE, BULK_HEAVY_BATCH_SIZE, runInChunks } from './bulk';
import { actionAmount, collectPayable } from './salaryBulk';

const salary = (id: string, status: SalaryStatus, periodMonth: string, pending = 100) =>
  ({ id, status, periodMonth, amountPaise: 200, paidAmountPaise: 200 - pending, pendingPaise: pending }) as SalaryDto;

describe('collectPayable', () => {
  /** A fake /salary list: it honours the status filter and the page. */
  function source(rows: SalaryDto[], pageSize = 100) {
    const requests: string[] = [];

    const fetchPage = async (status: SalaryStatus, page: number) => {
      requests.push(`${status}:${page}`);
      const matching = rows.filter((row) => row.status === status);
      return {
        data: matching.slice((page - 1) * pageSize, page * pageSize),
        meta: { total: matching.length },
      };
    };

    return { fetchPage, requests };
  }

  it('reads pending and partly paid records only, oldest month first', async () => {
    const { fetchPage } = source([
      salary('a', 'PENDING', '2026-11'),
      salary('b', 'PAID', '2026-08'),
      salary('c', 'PARTIALLY_PAID', '2026-09', 40),
      salary('d', 'CANCELLED', '2026-07'),
      salary('e', 'PENDING', '2026-10'),
    ]);

    const rows = await collectPayable(fetchPage);

    expect(rows.map((row) => row.id)).toEqual(['c', 'e', 'a']);
    expect(actionAmount('PAID', rows)).toBe(240);
  });

  it('is empty when nothing is payable', async () => {
    const { fetchPage } = source([salary('b', 'PAID', '2026-08')]);

    expect(await collectPayable(fetchPage)).toEqual([]);
  });
});

describe('heavy batch size', () => {
  it('sends chunks of 3 and keeps the order and the failures', async () => {
    const ids = ['1', '2', '3', '4', '5', '6', '7'];
    const sizes: number[] = [];

    const result = await runInChunks(
      ids,
      async (part) => {
        sizes.push(part.length);
        if (part[0] === '4') throw new Error('Network down');
        return { done: part, failed: [] };
      },
      { size: BULK_HEAVY_BATCH_SIZE },
    );

    expect(BULK_HEAVY_BATCH_SIZE).toBe(3);
    expect(BULK_HEAVY_BATCH_SIZE).toBeLessThan(BULK_BATCH_SIZE);
    expect(sizes).toEqual([3, 3, 1]);
    expect(result.done).toEqual(['1', '2', '3', '7']);
    expect(result.failed.map((f) => f.id)).toEqual(['4', '5', '6']);
  });
});

describe('bulkExtras text', () => {
  it('has the same keys in English and Marathi, none empty', () => {
    expect(Object.keys(mr).sort()).toEqual(Object.keys(en).sort());

    for (const dictionary of [en, mr]) {
      for (const value of Object.values(dictionary)) {
        expect(value.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('keeps the same {placeholders} in both languages', () => {
    const names = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(names(mr[key])).toEqual(names(en[key]));
    }
  });
});
