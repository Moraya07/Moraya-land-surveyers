import { describe, expect, it } from 'vitest';

import {
  categoriesFromRow,
  categoryFilterSchema,
  categoryLabels,
  resolveCategoryFilter,
} from '../src/lib/categories';
import { expenseListQuerySchema } from '../src/modules/expenses/schemas';
import { listExpenseRows } from '../src/modules/expenses/repo';
import { workerExpenseListSchema } from '../src/modules/worker/schemas';
import { listWorkerExpenses } from '../src/modules/worker/repo';
import { createFakeDb, type FakeCall } from './helpers/fakeDb';

const EMP = '33333333-3333-4333-8333-333333333333';

function expenseRow(
  id: string,
  amount: number,
  status: string,
  extra: Record<string, unknown>,
) {
  return {
    id,
    expense_no: `EX-${id}`,
    work_entry_id: `w-${id}`,
    expense_date: '2026-01-10',
    amount_paise: amount,
    remarks: null,
    status,
    void_reason: null,
    verified_at: null,
    created_at: '2026-01-10T04:00:00Z',
    employee: { id: EMP, name: 'Worker', employee_code: 'E1' },
    site: { id: 's1', name: 'Site A' },
    work_entry: {
      id: `w-${id}`,
      entry_no: `WE-${id}`,
      work_date: '2026-01-10',
      status,
    },
    ...extra,
  };
}

describe('category filter helpers', () => {
  it('parses a comma separated list', () => {
    expect(categoryFilterSchema.parse('FOOD,TRAVEL')).toEqual([
      'FOOD',
      'TRAVEL',
    ]);
    expect(categoryFilterSchema.parse(' FOOD ')).toEqual(['FOOD']);
  });

  it('rejects unknown or empty values', () => {
    expect(categoryFilterSchema.safeParse('FUEL').success).toBe(false);
    expect(categoryFilterSchema.safeParse('').success).toBe(false);
  });

  it('merges the old single filter and the new list without duplicates', () => {
    expect(resolveCategoryFilter({})).toBeUndefined();
    expect(resolveCategoryFilter({ category: 'FOOD' })).toEqual(['FOOD']);
    expect(
      resolveCategoryFilter({
        category: 'FOOD',
        categories: ['FOOD', 'TRAVEL'],
      }),
    ).toEqual(['FOOD', 'TRAVEL']);
  });

  it('writes all categories as one label for reports', () => {
    expect(categoryLabels(['TRAVEL', 'FOOD'])).toBe('Travel, Food');
    expect(categoryLabels(categoriesFromRow({ category: 'OTHER' }))).toBe(
      'Other',
    );
  });
});

describe('list query schemas', () => {
  it('admin list accepts category (old) and categories (new)', () => {
    expect(expenseListQuerySchema.safeParse({ category: 'FOOD' }).success).toBe(
      true,
    );

    const result = expenseListQuerySchema.safeParse({
      categories: 'FOOD,TRAVEL',
    });

    expect(result.success && result.data.categories).toEqual([
      'FOOD',
      'TRAVEL',
    ]);
    expect(
      expenseListQuerySchema.safeParse({ categories: 'FUEL' }).success,
    ).toBe(false);
  });

  it('worker list accepts categories too', () => {
    const result = workerExpenseListSchema.safeParse({
      categories: 'FOOD,OTHER',
    });

    expect(result.success && result.data.categories).toEqual([
      'FOOD',
      'OTHER',
    ]);
  });
});

describe('admin expense list: any category matches, no double count', () => {
  it('filters list AND totals with overlaps and shows all categories', async () => {
    const { db, calls } = createFakeDb((call: FakeCall) => {
      if (call.table !== 'expenses') return;

      const isTotals = call.filters.some(
        (f) => f[0] === 'select' && f[1] === 'amount_paise,status',
      );

      if (isTotals) {
        return {
          data: [
            { amount_paise: 100, status: 'VERIFIED' },
            { amount_paise: 50, status: 'PENDING_VERIFICATION' },
          ],
          count: 2,
        };
      }

      return {
        data: [
          expenseRow('1', 100, 'VERIFIED', {
            category: 'FOOD',
            categories: ['FOOD', 'TRAVEL'],
          }),
          // old row, written before the migration
          expenseRow('2', 50, 'PENDING_VERIFICATION', {
            category: 'TRAVEL',
          }),
        ],
        count: 2,
      };
    });

    const query = expenseListQuerySchema.parse({ categories: 'TRAVEL' });
    const result = await listExpenseRows(db, query);

    const overlaps = calls
      .filter((c) => c.table === 'expenses')
      .map((c) => c.filters.find((f) => f[0] === 'overlaps'));

    expect(overlaps).toHaveLength(2);
    expect(overlaps[0]).toEqual(['overlaps', 'categories', ['TRAVEL']]);
    expect(overlaps[1]).toEqual(['overlaps', 'categories', ['TRAVEL']]);

    expect(result.rows[0]?.categories).toEqual(['FOOD', 'TRAVEL']);
    expect(result.rows[1]?.categories).toEqual(['TRAVEL']);

    // 100 + 50, each expense counted once.
    expect(result.totals.verifiedPaise).toBe(100);
    expect(result.totals.pendingPaise).toBe(50);
  });

  it('old single ?category= still works (as a one-item list)', async () => {
    const { db, calls } = createFakeDb(() => ({ data: [], count: 0 }));

    await listExpenseRows(db, expenseListQuerySchema.parse({ category: 'FOOD' }));

    const filter = calls[0]?.filters.find((f) => f[0] === 'overlaps');

    expect(filter).toEqual(['overlaps', 'categories', ['FOOD']]);
  });
});

describe('worker expense list: any category matches', () => {
  it('filters list and totals, returns categories', async () => {
    const { db, calls } = createFakeDb((call: FakeCall) => {
      const isTotals = call.filters.some(
        (f) => f[0] === 'select' && f[1] === 'amount_paise,status',
      );

      if (isTotals) {
        return { data: [{ amount_paise: 100, status: 'VERIFIED' }] };
      }

      return {
        data: [
          expenseRow('1', 100, 'VERIFIED', {
            category: 'FOOD',
            categories: ['FOOD', 'OTHER'],
          }),
        ],
        count: 1,
      };
    });

    const result = await listWorkerExpenses(
      db,
      EMP,
      workerExpenseListSchema.parse({ categories: 'OTHER' }),
    );

    const overlaps = calls.map((c) => c.filters.find((f) => f[0] === 'overlaps'));

    expect(overlaps).toEqual([
      ['overlaps', 'categories', ['OTHER']],
      ['overlaps', 'categories', ['OTHER']],
    ]);
    expect(result.rows[0]?.categories).toEqual(['FOOD', 'OTHER']);
    expect(result.totals.totalPaise).toBe(100);
  });
});
