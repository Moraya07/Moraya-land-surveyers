import { z } from 'zod';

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
      ])
      .default('this-month'),
  })
  .strict();

export type AdminDashboardQuery = z.infer<
  typeof adminDashboardQuerySchema
>;