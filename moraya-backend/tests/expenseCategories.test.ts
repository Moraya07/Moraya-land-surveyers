import { describe, expect, it } from 'vitest';

import {
  categoriesFromRow,
  categoriesSchema,
  matchesCategoryFilter,
} from '../src/lib/categories';
import {
  workerWorkCreateSchema,
  workerWorkUpdateSchema,
} from '../src/modules/worker/schemas';
import {
  createWork,
  getWork,
} from '../src/modules/worker/service';
import type { AuthContext } from '../src/types/env';
import { createFakeDb, type FakeCall } from './helpers/fakeDb';

const ME = '33333333-3333-4333-8333-333333333333';
const SITE = '11111111-1111-4111-8111-111111111111';
const WORK_ID = '22222222-2222-4222-8222-222222222222';
const auth = { employeeId: ME, name: 'Worker' } as unknown as AuthContext;

const baseWork = {
  siteId: SITE,
  workDate: '2026-01-10',
  workTime: '09:30',
};

describe('categoriesSchema', () => {
  it('accepts one or many valid categories', () => {
    expect(categoriesSchema.safeParse(['FOOD']).success).toBe(true);
    expect(
      categoriesSchema.safeParse(['FOOD', 'TRAVEL', 'OTHER']).success,
    ).toBe(true);
  });

  it('rejects an empty list, duplicates and unknown values', () => {
    expect(categoriesSchema.safeParse([]).success).toBe(false);
    expect(categoriesSchema.safeParse(['FOOD', 'FOOD']).success).toBe(false);
    expect(categoriesSchema.safeParse(['FUEL']).success).toBe(false);
    expect(categoriesSchema.safeParse(undefined).success).toBe(false);
  });
});

describe('worker expense input', () => {
  const parse = (expense: unknown) =>
    workerWorkCreateSchema.safeParse({ ...baseWork, expense });

  it('accepts a list of categories', () => {
    const result = parse({
      amountPaise: 500,
      categories: ['FOOD', 'TRAVEL'],
    });

    expect(result.success).toBe(true);
    expect(result.success && result.data.expense?.categories).toEqual([
      'FOOD',
      'TRAVEL',
    ]);
  });

  it('still accepts the old single category', () => {
    const result = parse({ amountPaise: 500, category: 'FOOD' });

    expect(result.success && result.data.expense?.categories).toEqual([
      'FOOD',
    ]);
  });

  it('falls back to OTHER when no category is sent (old default)', () => {
    const result = parse({ amountPaise: 500 });

    expect(result.success && result.data.expense?.categories).toEqual([
      'OTHER',
    ]);
  });

  it('prefers categories when both are sent', () => {
    const result = parse({
      amountPaise: 500,
      category: 'OTHER',
      categories: ['TRANSPORT', 'FOOD'],
    });

    expect(result.success && result.data.expense?.categories).toEqual([
      'TRANSPORT',
      'FOOD',
    ]);
  });

  it('rejects empty, duplicate and invalid category lists', () => {
    for (const categories of [[], ['FOOD', 'FOOD'], ['FUEL']]) {
      const result = parse({ amountPaise: 500, categories });

      expect(result.success).toBe(false);

      if (!result.success) {
        // Invalid values report the index too (expense.categories.0).
        expect(
          result.error.issues[0]?.path.join('.').startsWith(
            'expense.categories',
          ),
        ).toBe(true);
      }
    }
  });

  it('works for the update schema too', () => {
    const result = workerWorkUpdateSchema.safeParse({
      expense: { amountPaise: 700, categories: ['FOOD', 'OTHER'] },
    });

    expect(result.success).toBe(true);
  });
});

describe('categoriesFromRow (old and new rows)', () => {
  it('reads the list when present', () => {
    expect(
      categoriesFromRow({ category: 'FOOD', categories: ['FOOD', 'TRAVEL'] }),
    ).toEqual(['FOOD', 'TRAVEL']);
  });

  it('falls back to the single category for old rows', () => {
    expect(categoriesFromRow({ category: 'FOOD' })).toEqual(['FOOD']);
    expect(categoriesFromRow({ category: 'FOOD', categories: [] })).toEqual([
      'FOOD',
    ]);
  });

  it('never returns an empty list', () => {
    expect(categoriesFromRow(null)).toEqual(['OTHER']);
    expect(categoriesFromRow({})).toEqual(['OTHER']);
    expect(categoriesFromRow({ categories: ['BAD'] })).toEqual(['OTHER']);
  });

  it('removes duplicates', () => {
    expect(categoriesFromRow({ categories: ['FOOD', 'FOOD'] })).toEqual([
      'FOOD',
    ]);
  });
});

describe('matchesCategoryFilter', () => {
  it('matches when ANY category is selected', () => {
    expect(matchesCategoryFilter(['FOOD', 'TRAVEL'], ['TRAVEL'])).toBe(true);
    expect(matchesCategoryFilter(['FOOD'], ['TRAVEL', 'FOOD'])).toBe(true);
    expect(matchesCategoryFilter(['FOOD'], ['TRAVEL'])).toBe(false);
  });

  it('empty filter matches everything', () => {
    expect(matchesCategoryFilter(['FOOD'], undefined)).toBe(true);
    expect(matchesCategoryFilter(['FOOD'], [])).toBe(true);
  });
});

function workRow(expense: unknown) {
  return {
    id: WORK_ID,
    entry_no: 'WE-2026-00001',
    surveyor_id: ME,
    created_by: ME,
    site_id: SITE,
    assistant_id: null,
    work_date: '2026-01-10',
    work_time: '09:30:00',
    remarks: null,
    status: 'DRAFT',
    version: 1,
    review_reason: null,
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

describe('create and read expenses with categories', () => {
  it('saves many categories and keeps the first as the primary category', async () => {
    const { db, calls } = createFakeDb((call: FakeCall) => {
      if (call.table === 'rpc:next_doc_no') return { data: 'XX-2026-00001' };
      if (call.table === 'sites') {
        return { data: { id: SITE, name: 'Site A', status: 'ACTIVE' } };
      }
      if (call.table === 'work_entries' && call.op === 'insert') {
        return { data: { id: WORK_ID } };
      }
      if (call.table === 'work_entries' && call.op === 'select') {
        return call.single
          ? {
              data: workRow({
                id: 'exp-1',
                expense_no: 'XX-2026-00001',
                amount_paise: 900,
                category: 'FOOD',
                categories: ['FOOD', 'TRAVEL'],
                status: 'DRAFT',
              }),
            }
          : { data: [] };
      }
      if (call.table === 'work_entry_versions') return { data: [] };
    });

    const detail = await createWork(db, auth, {
      ...baseWork,
      asDraft: true,
      expense: { amountPaise: 900, categories: ['FOOD', 'TRAVEL'] },
    });

    const insert = calls.find(
      (c) => c.table === 'expenses' && c.op === 'insert',
    );

    expect(insert?.payload).toMatchObject({
      category: 'FOOD',
      categories: ['FOOD', 'TRAVEL'],
      amount_paise: 900,
    });
    expect(detail.expense?.categories).toEqual(['FOOD', 'TRAVEL']);
    expect(detail.expense?.category).toBe('FOOD');
  });

  it('an old expense (no categories column value) loads with a list of one', async () => {
    const { db } = createFakeDb((call: FakeCall) => {
      if (call.table === 'work_entries' && call.single) {
        return {
          data: workRow({
            id: 'exp-1',
            expense_no: 'EX-2026-00001',
            amount_paise: 100,
            category: 'TRANSPORT',
            status: 'VERIFIED',
          }),
        };
      }
      if (call.table === 'work_entry_versions') return { data: [] };
    });

    const detail = await getWork(db, auth, WORK_ID);

    expect(detail.expense?.categories).toEqual(['TRANSPORT']);
  });
});
