import { Hono } from 'hono';
import type { AppEnv } from '../../types/env';
import { ok } from '../../lib/response';
import { parseQuery } from '../../lib/validate';
import { requireAdmin } from '../../middleware/rbac';
import { adminDashboardQuerySchema } from './schemas';
import {
  getAdminDashboard,
  getWorkerDashboard,
} from './service';
import { ensureSalaryRecordsSafely } from '../salary/fixedSalary';

export const dashboardRoutes = new Hono<AppEnv>();

dashboardRoutes.get(
  '/admin/dashboard',
  requireAdmin(),
  async (c) => {
    const query = parseQuery(
      c,
      adminDashboardQuerySchema,
    );

    await ensureSalaryRecordsSafely(c.var.db);
    const data = await getAdminDashboard(
      c.var.db,
      c.var.auth,
      query.period,
      query.date,
    );

    return ok(c, data);
  },
);

dashboardRoutes.get(
  '/worker/dashboard',
  async (c) => {
    await ensureSalaryRecordsSafely(c.var.db, { employeeId: c.var.auth.employeeId });
    const data = await getWorkerDashboard(
      c.var.db,
      c.var.auth,
    );

    return ok(c, data);
  },
);
