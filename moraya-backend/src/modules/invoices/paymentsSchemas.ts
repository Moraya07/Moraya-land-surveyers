import { z } from 'zod';
import { PAYMENT_MODES } from '../../types/env';
import { dateSchema } from '../../lib/dates';
import { paiseSchema } from '../../lib/money';

export const invoicePaymentIdParamSchema = z.string().uuid();

export const createInvoicePaymentSchema = z
  .object({
    amountPaise: paiseSchema,
    paymentDate: dateSchema,
    mode: z.enum(PAYMENT_MODES),
    reference: z.string().trim().max(120).optional(),
  })
  .strict();

export type CreateInvoicePaymentBody = z.infer<
  typeof createInvoicePaymentSchema
>;

export const cancelInvoicePaymentSchema = z
  .object({
    reason: z.string().trim().min(5).max(300),
  })
  .strict();

export type CancelInvoicePaymentBody = z.infer<
  typeof cancelInvoicePaymentSchema
>;