
import { z } from 'zod';
import { BULK_BATCH_SIZE, BULK_HEAVY_BATCH_SIZE } from '../../lib/bulk';
import { dateSchema } from '../../lib/dates';
import {
  paiseNonNegSchema,
  paiseSchema,
} from '../../lib/money';

const salaryStatusSchema = z.enum([
  'PENDING',
  'PAID',
  'PARTIALLY_PAID',
]);

const monthSchema = z.string().regex(
  /^\d{4}-(0[1-9]|1[0-2])$/,
  'Month must use YYYY-MM format.',
).refine(
  (value) => {
    const year = Number(value.slice(0, 4));
    return year >= 1;
  },
  'Enter a valid month.',
);

export const salaryIdParamSchema = z.string().uuid();

export const salaryListQuerySchema = z.object({
  employeeId: z.string().uuid().optional(),
  status: z.enum([
    'PENDING',
    'PAID',
    'PARTIALLY_PAID',
    'CANCELLED',
  ]).optional(),
  periodMonth: monthSchema.optional(),
  fromMonth: monthSchema.optional(),
  toMonth: monthSchema.optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum([
    'periodMonth:asc',
    'periodMonth:desc',
    'amountPaise:asc',
    'amountPaise:desc',
    'createdAt:asc',
    'createdAt:desc',
  ]).default('periodMonth:desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
}).strict().refine(
  (value) =>
    !value.fromMonth ||
    !value.toMonth ||
    value.fromMonth <= value.toMonth,
  {
    message: 'The fromMonth must be on or before the toMonth.',
    path: ['toMonth'],
  },
).refine(
  (value) =>
    !value.periodMonth ||
    (!value.fromMonth && !value.toMonth),
  {
    message: 'Use periodMonth or a month range, not both.',
    path: ['periodMonth'],
  },
);

export const createSalaryBodySchema = z.object({
  employeeId: z.string().uuid(),
  periodMonth: monthSchema,
  amountPaise: paiseSchema,
  status: z.enum([
    'PENDING',
    'PAID',
    'PARTIALLY_PAID',
    'CANCELLED',
  ]),
  paidAmountPaise: paiseNonNegSchema.optional(),
  creditedDate: dateSchema.nullable().optional(),
  remarks: z.string().trim().max(300).nullable().optional(),
}).strict();

export const updateSalaryBodySchema = z.object({
  amountPaise: paiseSchema.optional(),
  paidAmountPaise: paiseNonNegSchema.optional(),
  creditedDate: dateSchema.nullable().optional(),
  status: salaryStatusSchema.optional(),
  remarks: z.string().trim().max(300).nullable().optional(),
  reason: z.string().trim().min(5).max(300).optional(),
}).strict().refine(
  (value) =>
    value.amountPaise !== undefined ||
    value.paidAmountPaise !== undefined ||
    value.creditedDate !== undefined ||
    value.status !== undefined ||
    value.remarks !== undefined,
  {
    message: 'At least one field must be provided.',
    path: ['_'],
  },
);

export const fixedSalaryBodySchema = z.object({
  monthlySalaryPaise: paiseNonNegSchema,
}).strict();

export const cancelSalaryBodySchema = z.object({
  reason: z.string().trim().min(5).max(300),
}).strict();

// One amount for many employees. Fewer per request than the other bulk
// actions: a fixed salary change fills in missing months first.
export const bulkFixedSalaryBodySchema = z.object({
  employeeIds: z
    .array(z.string().uuid())
    .min(1)
    .max(BULK_HEAVY_BATCH_SIZE)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'Employee IDs must be unique.',
    }),
  monthlySalaryPaise: paiseNonNegSchema,
}).strict();

const bulkSalaryIdsSchema = z
  .array(z.string().uuid())
  .min(1)
  .max(BULK_BATCH_SIZE)
  .refine((ids) => new Set(ids).size === ids.length, {
    message: 'Salary IDs must be unique.',
  });

// One credited date and one reason for every record in the request.
export const bulkMarkPaidSalarySchema = z.object({
  ids: bulkSalaryIdsSchema,
  creditedDate: dateSchema,
  // Optional: marking paid needs no reason.
  reason: z.string().trim().min(5).max(300).optional(),
}).strict();

// Bulk back to Pending: no reason needed.
export const bulkMarkPendingSalarySchema = z.object({
  ids: bulkSalaryIdsSchema,
  reason: z.string().trim().min(5).max(300).optional(),
}).strict();

// Bulk cancel: one reason for every record.
export const bulkSalaryReasonSchema = z.object({
  ids: bulkSalaryIdsSchema,
  reason: z.string().trim().min(5).max(300),
}).strict();

export type SalaryListQuery = z.infer<typeof salaryListQuerySchema>;
export type CreateSalaryBody = z.infer<typeof createSalaryBodySchema>;
export type UpdateSalaryBody = z.infer<typeof updateSalaryBodySchema>;
export type CancelSalaryBody = z.infer<typeof cancelSalaryBodySchema>;
