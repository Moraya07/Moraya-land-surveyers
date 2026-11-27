
import { z } from 'zod';
import { VERIFICATION_STATUSES } from '../../types/env';
import { dateSchema } from '../../lib/dates';

export const workEntryIdParamSchema = z.string().uuid();

export const workEntryListQuerySchema = z.object({
  status: z.enum(VERIFICATION_STATUSES).optional(),
  siteId: z.string().uuid().optional(),
  employeeId: z.string().uuid().optional(),
  assistantId: z.string().uuid().optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum([
    'workDate:asc',
    'workDate:desc',
    'entryNo:asc',
    'entryNo:desc',
    'createdAt:asc',
    'createdAt:desc',
    'status:asc',
    'status:desc',
  ]).default('workDate:desc'),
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

export type WorkEntryListQuery = z.infer<typeof workEntryListQuerySchema>;
