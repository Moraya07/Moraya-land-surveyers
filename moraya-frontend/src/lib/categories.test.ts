import { describe, expect, it } from 'vitest';

import {
  categoriesOf,
  categoryText,
  sameCategories,
  sortCategories,
  toggleCategory,
} from './categories';

describe('categoriesOf', () => {
  it('uses the list when present, in display order', () => {
    expect(
      categoriesOf({ category: 'FOOD', categories: ['OTHER', 'FOOD'] }),
    ).toEqual(['FOOD', 'OTHER']);
  });

  it('falls back to the single category for old data', () => {
    expect(categoriesOf({ category: 'TRAVEL' })).toEqual(['TRAVEL']);
    expect(categoriesOf({ category: 'TRAVEL', categories: [] })).toEqual([
      'TRAVEL',
    ]);
  });

  it('is empty when there is no expense', () => {
    expect(categoriesOf(null)).toEqual([]);
    expect(categoriesOf(undefined)).toEqual([]);
  });
});

describe('toggleCategory', () => {
  it('adds a category and keeps the display order', () => {
    expect(toggleCategory(['FOOD'], 'TRAVEL')).toEqual(['TRAVEL', 'FOOD']);
  });

  it('removes a selected category', () => {
    expect(toggleCategory(['TRAVEL', 'FOOD'], 'TRAVEL')).toEqual(['FOOD']);
  });

  it('can reach 2 or more categories', () => {
    let list = toggleCategory([], 'FOOD');
    list = toggleCategory(list, 'TRANSPORT');
    expect(list).toEqual(['FOOD', 'TRANSPORT']);
  });
});

describe('sortCategories / sameCategories', () => {
  it('removes duplicates', () => {
    expect(sortCategories(['FOOD', 'FOOD', 'TRAVEL'])).toEqual([
      'TRAVEL',
      'FOOD',
    ]);
  });

  it('compares as a set', () => {
    expect(sameCategories(['FOOD', 'TRAVEL'], ['TRAVEL', 'FOOD'])).toBe(true);
    expect(sameCategories(['FOOD'], ['FOOD', 'TRAVEL'])).toBe(false);
    expect(sameCategories([], [])).toBe(true);
  });
});

describe('categoryText', () => {
  const t = (key: string) => key.replace('category.', '').toLowerCase();

  it('shows every category, comma separated', () => {
    expect(
      categoryText({ category: 'FOOD', categories: ['FOOD', 'TRAVEL'] }, t),
    ).toBe('travel, food');
  });

  it('old single-category expenses still show correctly', () => {
    expect(categoryText({ category: 'TRANSPORT' }, t)).toBe('transport');
  });

  it('is empty when there is no expense', () => {
    expect(categoryText(null, t)).toBe('');
  });
});
