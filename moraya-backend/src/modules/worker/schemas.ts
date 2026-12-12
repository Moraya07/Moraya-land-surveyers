
import { z } from 'zod';
import {
  EXPENSE_CATEGORIES,
  VERIFICATION_STATUSES,
} from '../../types/env';
import { dateSchema, timeSchema } from '../../lib/dates';
import { categoriesSchema, categoryFilterSchema } from '../../lib/categories';

const uuidSchema = z.string().uuid();

export const workerWorkListSchema = z.object({
  status: z.enum(VERIFICATION_STATUSES).optional(),
  siteId: uuidSchema.optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
}).superRefine((value, ctx) => {
  if (value.from && value.to && value.from > value.to) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['to'],
      message: 'To date must be on or after from date.',
    });
  }
});

// An expense has a LIST of categories. Old clients still send one `category`;
// it is turned into a list of one. If both are sent, `categories` wins.
// A request with neither falls back to ['OTHER'] (the old default).
export const workerExpenseSchema = z.object({
  amountPaise: z.number().int().min(1).max(10_000_000),
  categories: categoriesSchema.optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  remarks: z.string().trim().max(200).nullable().optional(),
}).transform(({ category, categories, ...rest }) => ({
  ...rest,
  categories: categories ?? [category ?? 'OTHER' as const],
}));

const workFields = {
  siteId: uuidSchema,
  workDate: dateSchema,
  workTime: timeSchema,
  assistantId: uuidSchema.nullable().optional(),
  expense: workerExpenseSchema.nullable().optional(),
  remarks: z.string().trim().max(500).nullable().optional(),
};

export const workerWorkCreateSchema = z.object({
  ...workFields,
  // Admins only: the employee the work is recorded for (may be the admin).
  // Left out = the caller themselves, exactly as before.
  surveyorId: uuidSchema.optional(),
  asDraft: z.boolean().default(false),
});

export const workerWorkUpdateSchema = z.object(workFields)
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required.',
  });

export const workerSubmitSchema = z.object({});

export const workerCancelSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export const workerExpenseListSchema = z.object({
  status: z.enum(VERIFICATION_STATUSES).optional(),
  siteId: uuidSchema.optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  categories: categoryFilterSchema.optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
}).superRefine((value, ctx) => {
  if (value.from && value.to && value.from > value.to) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['to'],
      message: 'To date must be on or after from date.',
    });
  }
});

export const workerSiteListSchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.string().trim().max(30).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const workerIdParamSchema = z.object({
  id: uuidSchema,
});

export const workerSalaryListSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export type WorkerWorkListQuery = z.infer<typeof workerWorkListSchema>;
export type WorkerWorkCreate = z.infer<typeof workerWorkCreateSchema>;
export type WorkerWorkUpdate = z.infer<typeof workerWorkUpdateSchema>;
export type WorkerExpenseListQuery = z.infer<typeof workerExpenseListSchema>;
export type WorkerSiteListQuery = z.infer<typeof workerSiteListSchema>;
export type WorkerSalaryListQuery = z.infer<typeof workerSalaryListSchema>;
