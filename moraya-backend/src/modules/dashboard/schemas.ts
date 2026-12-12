import { z } from 'zod';

import { dateSchema } from '../../lib/dates';

export const adminDashboardQuerySchema = z
  .object({
    period: z
      .enum([
        'today',
        'this-week',
        'this-month',
        'previous-month',
        'this-fy',
        'all',
        'custom',
      ])
      .default('this-month'),
    /** One calendar day (YYYY-MM-DD). Required for the custom dashboard. */
    date: dateSchema.optional(),
  })
  .strict()
  .superRefine((query, ctx) => {
    if (query.period === 'custom' && !query.date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['date'],
        message: 'Choose a date for the custom dashboard.',
      });
    }
  });

export type AdminDashboardQuery = z.infer<
  typeof adminDashboardQuerySchema
>;
