import { z } from 'zod';

import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
} from '../types/env';

/**
 * A list of expense categories: at least 1, only valid values, no duplicates.
 */
export const categoriesSchema = z
  .array(z.enum(EXPENSE_CATEGORIES), {
    invalid_type_error: 'Select at least one category.',
  })
  .min(1, 'Select at least one category.')
  .refine((list) => new Set(list).size === list.length, {
    message: 'Each category can be selected only once.',
  });

const VALID = new Set<string>(EXPENSE_CATEGORIES);

/**
 * Reads the categories of an expense row (or embed) coming from the database.
 *
 * Prefers the `categories` list; falls back to the old single `category`
 * so rows written before the migration (or by old code) still load.
 * Always returns at least one valid category.
 */
export function categoriesFromRow(row: unknown): ExpenseCategory[] {
  const source =
    typeof row === 'object' && row !== null
      ? (row as { categories?: unknown; category?: unknown })
      : {};

  const list = Array.isArray(source.categories)
    ? (source.categories as unknown[]).filter(
        (value): value is ExpenseCategory =>
          typeof value === 'string' && VALID.has(value),
      )
    : [];

  if (list.length > 0) {
    return [...new Set(list)];
  }

  if (typeof source.category === 'string' && VALID.has(source.category)) {
    return [source.category as ExpenseCategory];
  }

  return ['OTHER'];
}

/**
 * Does an expense match a category filter? True when ANY of its categories
 * is in the filter (an empty filter matches everything).
 */
export function matchesCategoryFilter(
  expenseCategories: readonly string[],
  filter: readonly string[] | undefined,
): boolean {
  if (!filter || filter.length === 0) {
    return true;
  }

  return expenseCategories.some((category) => filter.includes(category));
}

const LABELS: Record<ExpenseCategory, string> = {
  TRAVEL: 'Travel',
  FOOD: 'Food',
  TRANSPORT: 'Transport',
  OTHER: 'Other',
};

/** "Travel, Food" - for reports and exports. */
export function categoryLabels(
  categories: readonly ExpenseCategory[],
): string {
  return categories.map((category) => LABELS[category]).join(', ');
}

/**
 * Category filter from a query string: `?categories=FOOD,TRAVEL`.
 * Unknown values are rejected, at most 4 values (one per category).
 */
export const categoryFilterSchema = z
  .string()
  .trim()
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.enum(EXPENSE_CATEGORIES)).min(1).max(EXPENSE_CATEGORIES.length));

/**
 * Merge the old single `category` filter and the new `categories` list into
 * one list (or undefined when no category filter was sent). Used with the
 * database "overlaps" operator, so an expense matches if ANY of its
 * categories is in the list - and it is still one row, so totals never count
 * it twice.
 */
export function resolveCategoryFilter(query: {
  category?: ExpenseCategory | undefined;
  categories?: readonly ExpenseCategory[] | undefined;
}): ExpenseCategory[] | undefined {
  const merged = new Set<ExpenseCategory>([
    ...(query.categories ?? []),
    ...(query.category ? [query.category] : []),
  ]);

  return merged.size > 0 ? [...merged] : undefined;
}
