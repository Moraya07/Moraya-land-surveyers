import { z } from 'zod';
import { BULK_BATCH_SIZE } from '../../lib/bulk';
import { dateSchema } from '../../lib/dates';
import { paiseSchema } from '../../lib/money';

const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must use YYYY-MM format.');

const noteSchema = z.string().trim().max(300).nullable().optional();
const page = z.coerce.number().int().min(1).default(1);
const pageSize = z.coerce.number().int().min(1).max(100).default(25);

const rangeError = {
  message: 'The fromMonth must be on or before the toMonth.',
  path: ['toMonth'],
};

const inOrder = (value: { fromMonth?: string; toMonth?: string }) =>
  !value.fromMonth || !value.toMonth || value.fromMonth <= value.toMonth;

export const advanceIdParamSchema = z.string().uuid();

export const advanceListQuerySchema = z
  .object({
    employeeId: z.string().uuid().optional(),
    fromMonth: monthSchema.optional(),
    toMonth: monthSchema.optional(),
    q: z.string().trim().max(100).optional(),
    page,
    pageSize,
  })
  .strict()
  .refine(inOrder, rangeError);

export const createAdvanceBodySchema = z
  .object({
    employeeId: z.string().uuid(),
    amountPaise: paiseSchema,
    date: dateSchema,
    note: noteSchema,
  })
  .strict();

export const updateAdvanceBodySchema = z
  .object({
    amountPaise: paiseSchema.optional(),
    date: dateSchema.optional(),
    note: noteSchema,
  })
  .strict()
  .refine(
    (value) =>
      value.amountPaise !== undefined ||
      value.date !== undefined ||
      value.note !== undefined,
    { message: 'At least one field must be provided.', path: ['_'] },
  );

export type AdvanceListQuery = z.infer<typeof advanceListQuerySchema>;
export type CreateAdvanceBody = z.infer<typeof createAdvanceBodySchema>;
export type UpdateAdvanceBody = z.infer<typeof updateAdvanceBodySchema>;

// Bulk delete: up to BULK_BATCH_SIZE advances; the frontend sends chunks.
export const bulkDeleteAdvanceSchema = z
  .object({
    ids: z
      .array(z.string().uuid())
      .min(1)
      .max(BULK_BATCH_SIZE)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: 'Advance IDs must be unique.',
      }),
  })
  .strict();
