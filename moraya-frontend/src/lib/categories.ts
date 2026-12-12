import type { ExpenseCategory } from '../api/types';

/** Fixed display order. Also the order saved to the server (first = primary). */
export const CATEGORY_ORDER: readonly ExpenseCategory[] = [
  'TRAVEL',
  'FOOD',
  'TRANSPORT',
  'OTHER',
];

/**
 * All categories of an expense. Old data (or an old server) may only have the
 * single `category`, so fall back to it. Never returns an empty list for a
 * real expense.
 */
export function categoriesOf(
  expense:
    | { categories?: readonly ExpenseCategory[] | null; category?: ExpenseCategory | null }
    | null
    | undefined,
): ExpenseCategory[] {
  if (!expense) return [];

  if (expense.categories && expense.categories.length > 0) {
    return sortCategories(expense.categories);
  }

  return expense.category ? [expense.category] : [];
}

/** Sort into the fixed display order and remove duplicates. */
export function sortCategories(
  list: readonly ExpenseCategory[],
): ExpenseCategory[] {
  return CATEGORY_ORDER.filter((category) => list.includes(category));
}

/** Add or remove one category and keep the fixed order. */
export function toggleCategory(
  current: readonly ExpenseCategory[],
  category: ExpenseCategory,
): ExpenseCategory[] {
  return current.includes(category)
    ? current.filter((item) => item !== category)
    : sortCategories([...current, category]);
}

/** Same set of categories, ignoring order. */
export function sameCategories(
  a: readonly ExpenseCategory[],
  b: readonly ExpenseCategory[],
): boolean {
  return a.length === b.length && a.every((category) => b.includes(category));
}

/**
 * "Travel, Food" - every selected category as text, in the current language.
 * Works for old rows that only have the single `category`.
 */
export function categoryText(
  expense:
    | { categories?: readonly ExpenseCategory[] | null; category?: ExpenseCategory | null }
    | null
    | undefined,
  t: (key: string) => string,
): string {
  return categoriesOf(expense)
    .map((category) => t(`category.${category}`))
    .join(', ');
}
