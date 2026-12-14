
import { z } from 'zod';
import { BULK_BATCH_SIZE } from '../../lib/bulk';
import { SITE_STATUSES } from '../../types/env';
import { dateSchema } from '../../lib/dates';
import { paiseSchema } from '../../lib/money';

export const siteIdParamSchema = z.string().uuid();

// GET /api/sites/clients?siteId=<uuid>  (siteId is optional: without it, all clients)
export const siteClientsQuerySchema = z.object({
  siteId: z.string().uuid().optional(),
});

export const siteListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(SITE_STATUSES).optional(),
  client: z.string().trim().max(120).optional(),
  sort: z.enum([
    'name:asc',
    'name:desc',
    'siteDate:asc',
    'siteDate:desc',
    'clientName:asc',
    'clientName:desc',
    'createdAt:asc',
    'createdAt:desc',
    'srNo:asc',
    'srNo:desc',
  ]).default('srNo:desc'),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const createSiteSchema = z.object({
  siteDate: dateSchema,
  location: z.string().trim().min(2).max(150),
  name: z.string().trim().min(2).max(120),
  clientName: z.string().trim().min(2).max(120),
  status: z.enum(SITE_STATUSES).default('ACTIVE'),
  defaultRatePaise: paiseSchema.optional(),
});

export const updateSiteSchema = z.object({
  siteDate: dateSchema.optional(),
  location: z.string().trim().min(2).max(150).optional(),
  name: z.string().trim().min(2).max(120).optional(),
  clientName: z.string().trim().min(2).max(120).optional(),
  defaultRatePaise: paiseSchema.nullable().optional(),
}).refine(
  (value) => Object.keys(value).length > 0,
  { message: 'Provide at least one field to update.' },
);

export const updateSiteStatusSchema = z.object({
  status: z.enum(SITE_STATUSES),
  reason: z.string().trim().min(5).max(300).optional(),
});

// Activate or deactivate many sites with one reason. A reason is required to
// deactivate. To activate it is optional, but a completed site needs one: that
// site is reported as failed, as it is for a single change.
export const bulkSiteStatusSchema = z
  .object({
    ids: z
      .array(z.string().uuid())
      .min(1)
      .max(BULK_BATCH_SIZE)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: 'Site IDs must be unique.',
      }),
    status: z.enum(['ACTIVE', 'INACTIVE']),
    reason: z.string().trim().min(5).max(300).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.status === 'INACTIVE' && !value.reason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'A reason of 5 to 300 characters is required.',
      });
    }
  });

export const siteRelatedListQuerySchema = z.object({
  status: z.string().trim().max(40).optional(),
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

export type SiteListQuery = z.infer<typeof siteListQuerySchema>;
export type CreateSiteInput = z.infer<typeof createSiteSchema>;
export type UpdateSiteInput = z.infer<typeof updateSiteSchema>;
export type UpdateSiteStatusInput = z.infer<typeof updateSiteStatusSchema>;
export type SiteRelatedListQuery = z.infer<typeof siteRelatedListQuerySchema>;
