
import { z } from 'zod';
import { dateSchema } from '../../lib/dates';
import { paiseSchema } from '../../lib/money';
import { BULK_BATCH_SIZE } from '../../lib/bulk';

const quantitySchema = z.number()
  .positive()
  .max(99999.99)
  .refine(
    (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
    'Quantity can have at most 2 decimal places.',
  );

const invoiceItemSchema = z.object({
  description: z.string().trim().min(1).max(300),
  quantity: quantitySchema,
  unit: z.string().trim().min(1).max(20).default('VISIT')
    .transform((value) => value.toUpperCase()),
  ratePaise: paiseSchema,
}).strict();

const visitDatesSchema = z.array(dateSchema)
  .max(100)
  .refine(
    (dates) => new Set(dates).size === dates.length,
    'Visit dates must be unique.',
  );

export const invoiceIdParamSchema = z.string().uuid();

export const invoiceListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum([
    'DRAFT',
    'ISSUED',
    'PARTIALLY_PAID',
    'PAID',
    'CANCELLED',
  ]).optional(),
  clientName: z.string().trim().max(100).optional(),
  siteId: z.string().uuid().optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  sort: z.enum([
    'invoiceDate:asc',
    'invoiceDate:desc',
    'invoiceNo:asc',
    'invoiceNo:desc',
    'totalPaise:asc',
    'totalPaise:desc',
    'createdAt:asc',
    'createdAt:desc',
  ]).default('invoiceDate:desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
}).strict().refine(
  (value) => !value.from || !value.to || value.from <= value.to,
  {
    message: 'The from date must be on or before the to date.',
    path: ['to'],
  },
);

// from / to are optional: without a period every visit of the site is returned.
// invoiceId (when editing a draft) keeps that invoice's own dates "unbilled".
export const visitSuggestionQuerySchema = z.object({
  siteId: z.string().uuid(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  invoiceId: z.string().uuid().optional(),
}).strict().refine(
  (value) => !value.from || !value.to || value.from <= value.to,
  {
    message: 'The from date must be on or before the to date.',
    path: ['to'],
  },
);

export const createInvoiceBodySchema = z.object({
  siteId: z.string().uuid(),
  invoiceDate: dateSchema,
  periodFrom: dateSchema.optional(),
  periodTo: dateSchema.optional(),
  clientName: z.string().trim().min(1).max(100).optional(),
  items: z.array(invoiceItemSchema).min(1).max(30),
  visitDates: visitDatesSchema.optional(),
  remarks: z.string().trim().max(500).nullable().optional(),
}).strict().refine(
  (value) =>
    !value.periodFrom ||
    !value.periodTo ||
    value.periodFrom <= value.periodTo,
  {
    message: 'The periodFrom must be on or before periodTo.',
    path: ['periodTo'],
  },
);

export const updateInvoiceBodySchema = z.object({
  siteId: z.string().uuid().optional(),
  invoiceDate: dateSchema.optional(),
  periodFrom: dateSchema.nullable().optional(),
  periodTo: dateSchema.nullable().optional(),
  clientName: z.string().trim().min(1).max(100).optional(),
  items: z.array(invoiceItemSchema).min(1).max(30).optional(),
  visitDates: visitDatesSchema.optional(),
  remarks: z.string().trim().max(500).nullable().optional(),
}).strict().refine(
  (value) =>
    value.siteId !== undefined ||
    value.invoiceDate !== undefined ||
    value.periodFrom !== undefined ||
    value.periodTo !== undefined ||
    value.clientName !== undefined ||
    value.items !== undefined ||
    value.visitDates !== undefined ||
    value.remarks !== undefined,
  {
    message: 'At least one field must be provided.',
    path: ['_'],
  },
).refine(
  (value) =>
    value.periodFrom === undefined ||
    value.periodFrom === null ||
    value.periodTo === undefined ||
    value.periodTo === null ||
    value.periodFrom <= value.periodTo,
  {
    message: 'The periodFrom must be on or before periodTo.',
    path: ['periodTo'],
  },
);

export const issueInvoiceBodySchema = z.object({}).strict();

export const cancelInvoiceBodySchema = z.object({
  reason: z.string().trim().min(5).max(300),
}).strict();

// Bulk issue / cancel. The order of the ids is kept: invoices are numbered in
// the order they are sent.
const bulkInvoiceIdsSchema = z
  .array(z.string().uuid())
  .min(1)
  .max(BULK_BATCH_SIZE)
  .refine((ids) => new Set(ids).size === ids.length, {
    message: 'Invoice IDs must be unique.',
  });

export const bulkIssueInvoiceSchema = z.object({
  ids: bulkInvoiceIdsSchema,
}).strict();

export const bulkCancelInvoiceSchema = z.object({
  ids: bulkInvoiceIdsSchema,
  reason: z.string().trim().min(5).max(300),
}).strict();

export type InvoiceListQuery = z.infer<typeof invoiceListQuerySchema>;
export type VisitSuggestionQuery = z.infer<typeof visitSuggestionQuerySchema>;
export type CreateInvoiceBody = z.infer<typeof createInvoiceBodySchema>;
export type UpdateInvoiceBody = z.infer<typeof updateInvoiceBodySchema>;
