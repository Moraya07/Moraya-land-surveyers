
import { z } from 'zod';
import { INCOME_STATUSES } from '../../types/env';
import { dateSchema } from '../../lib/dates';
import { BULK_BATCH_SIZE } from '../../lib/bulk';
import {
  paiseNonNegSchema,
  paiseSchema,
} from '../../lib/money';

export const incomeIdParamSchema = z.string().uuid();

export const incomeListQuerySchema = z.object({
  siteId: z.string().uuid().optional(),
  status: z.enum(INCOME_STATUSES).optional(),
  clientName: z.string().trim().max(100).optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum([
    'incomeDate:asc',
    'incomeDate:desc',
    'amountPaise:asc',
    'amountPaise:desc',
    'createdAt:asc',
    'createdAt:desc',
    'status:asc',
    'status:desc',
  ]).default('incomeDate:desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
}).strict().refine(
  (value) => !value.from || !value.to || value.from <= value.to,
  {
    message: 'The from date must be on or before the to date.',
    path: ['to'],
  },
);

export const createIncomeBodySchema = z.object({
  siteId: z.string().uuid(),
  incomeDate: dateSchema,
  amountPaise: paiseSchema,
  status: z.enum(INCOME_STATUSES),
  receivedPaise: paiseNonNegSchema.optional(),
  reference: z.string().trim().max(150).nullable().optional(),
  remarks: z.string().trim().max(500).nullable().optional(),
}).strict();

export const updateIncomeBodySchema = z.object({
  incomeDate: dateSchema.optional(),
  amountPaise: paiseSchema.optional(),
  receivedPaise: paiseNonNegSchema.nullable().optional(),
  status: z.enum([
    'PENDING',
    'RECEIVED',
    'PARTIALLY_RECEIVED',
  ]).optional(),
  reference: z.string().trim().max(150).nullable().optional(),
  remarks: z.string().trim().max(500).nullable().optional(),
  reason: z.string().trim().min(5).max(300).optional(),
}).strict().refine(
  (value) =>
    value.incomeDate !== undefined ||
    value.amountPaise !== undefined ||
    value.receivedPaise !== undefined ||
    value.status !== undefined ||
    value.reference !== undefined ||
    value.remarks !== undefined,
  {
    message: 'At least one field must be provided.',
    path: ['_'],
  },
);

export const cancelIncomeBodySchema = z.object({
  reason: z.string().trim().min(5).max(300),
}).strict();

// One income date and one reason for every record in the request.
export const bulkReceiveIncomeSchema = z.object({
  ids: z
    .array(z.string().uuid())
    .min(1)
    .max(BULK_BATCH_SIZE)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'Income IDs must be unique.',
    }),
  incomeDate: dateSchema,
  // Optional: marking received needs no reason.
  reason: z.string().trim().min(5).max(300).optional(),
}).strict();

export type IncomeListQuery = z.infer<typeof incomeListQuerySchema>;
export type CreateIncomeBody = z.infer<typeof createIncomeBodySchema>;
export type UpdateIncomeBody = z.infer<typeof updateIncomeBodySchema>;
export type CancelIncomeBody = z.infer<typeof cancelIncomeBodySchema>;
