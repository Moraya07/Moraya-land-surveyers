
import { z } from 'zod';
import { BULK_BATCH_SIZE } from '../../lib/bulk';
import {
  EXPENSE_CATEGORIES,
  VERIFICATION_STATUSES,
} from '../../types/env';
import { dateSchema } from '../../lib/dates';
import { categoryFilterSchema } from '../../lib/categories';

export const expenseIdParamSchema = z.string().uuid();

export const expenseListQuerySchema = z.object({
  status: z.enum(VERIFICATION_STATUSES).optional(),
  siteId: z.string().uuid().optional(),
  employeeId: z.string().uuid().optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  // Comma separated, e.g. ?categories=FOOD,TRAVEL. Matches if ANY category matches.
  categories: categoryFilterSchema.optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum([
    'expenseDate:asc',
    'expenseDate:desc',
    'amountPaise:asc',
    'amountPaise:desc',
    'createdAt:asc',
    'createdAt:desc',
    'status:asc',
    'status:desc',
  ]).default('expenseDate:desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
}).strict().refine(
  (value) => !value.from || !value.to || value.from <= value.to,
  {
    message: 'The from date must be on or before the to date.',
    path: ['to'],
  },
);

export const voidExpenseBodySchema = z.object({
  reason: z.string().trim().min(5).max(300),
}).strict();

// One reason for every expense in the request.
export const bulkVoidExpenseBodySchema = z.object({
  ids: z
    .array(z.string().uuid())
    .min(1)
    .max(BULK_BATCH_SIZE)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'Expense IDs must be unique.',
    }),
  reason: z.string().trim().min(5).max(300),
}).strict();

export type ExpenseListQuery = z.infer<typeof expenseListQuerySchema>;
export type VoidExpenseBody = z.infer<typeof voidExpenseBodySchema>;
