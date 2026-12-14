
import { z } from 'zod';
import { BULK_BATCH_SIZE } from '../../lib/bulk';
import { dateSchema, timeSchema } from '../../lib/dates';
import { workerExpenseSchema } from '../worker/schemas';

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

const bulkIdsSchema = z
  .array(z.string().uuid())
  .min(1)
  .max(BULK_BATCH_SIZE)
  .superRefine((ids, ctx) => {
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Work entry IDs must be unique.',
      });
    }
  });

export const bulkApproveSchema = z.object({
  ids: bulkIdsSchema,
});

// One review action for many entries. The reason is applied to every entry
// and is required (5 to 500 characters) for reject and request changes.
export const bulkReviewSchema = z
  .object({
    ids: bulkIdsSchema,
    action: z.enum(['APPROVE', 'REJECT', 'REQUEST_CHANGES']),
    reason: z.string().trim().min(5).max(500).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.action !== 'APPROVE' && !value.reason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'A reason of 5 to 500 characters is required.',
      });
    }
  });

// Admin edit of a pending entry: the same fields as the worker edit, plus
// the surveyor. Send only what changed.
export const adminEditWorkSchema = z.object({
  surveyorId: z.string().uuid(),
  siteId: z.string().uuid(),
  workDate: dateSchema,
  workTime: timeSchema,
  assistantId: z.string().uuid().nullable(),
  expense: workerExpenseSchema.nullable(),
  remarks: z.string().trim().max(500).nullable(),
}).partial().refine((value) => Object.keys(value).length > 0, {
  message: 'At least one field is required.',
});

export type AdminEditWorkInput = z.infer<typeof adminEditWorkSchema>;

export type VerificationQueueQuery =
  z.infer<typeof verificationQueueQuerySchema>;

export type VerificationReasonInput =
  z.infer<typeof verificationReasonSchema>;

export type BulkApproveInput =
  z.infer<typeof bulkApproveSchema>;

export type BulkReviewInput =
  z.infer<typeof bulkReviewSchema>;
