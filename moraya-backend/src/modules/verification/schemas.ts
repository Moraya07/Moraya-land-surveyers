
import { z } from 'zod';
import { dateSchema } from '../../lib/dates';

export const verificationQueueQuerySchema = z.object({
  siteId: z.string().uuid().optional(),
  employeeId: z.string().uuid().optional(),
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

export const verificationEntryIdSchema = z.string().uuid();

export const verificationReasonSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});

export const approveBodySchema = z.object({});

export const bulkApproveSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(10),
}).superRefine((value, ctx) => {
  if (new Set(value.ids).size !== value.ids.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['ids'],
      message: 'Work entry IDs must be unique.',
    });
  }
});

export type VerificationQueueQuery =
  z.infer<typeof verificationQueueQuerySchema>;

export type VerificationReasonInput =
  z.infer<typeof verificationReasonSchema>;

export type BulkApproveInput =
  z.infer<typeof bulkApproveSchema>;
