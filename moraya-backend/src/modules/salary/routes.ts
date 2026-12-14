
import { Hono } from 'hono';
import type { AppEnv } from '../../types/env';

import { ok, created, list } from '../../lib/response';
import { buildPageMeta } from '../../lib/pagination';
import { parseBody, parseParam, parseQuery } from '../../lib/validate';
import { requirePermission } from '../../middleware/rbac';

import {
  bulkFixedSalaryBodySchema,
  bulkMarkPaidSalarySchema,
  bulkMarkPendingSalarySchema,
  bulkSalaryReasonSchema,
  cancelSalaryBodySchema,
  createSalaryBodySchema,
  fixedSalaryBodySchema,
  salaryIdParamSchema,
  salaryListQuerySchema,
  updateSalaryBodySchema,
} from './schemas';

import {
  bulkCancelSalaries,
  bulkMarkSalariesPaid,
  bulkMarkSalariesPending,
  cancelSalary,
  createSalary,
  getSalary,
  getSalaries,
  updateSalary,
} from './service';
import {
  bulkSetFixedSalary,
  ensureSalaryRecords,
  listFixedSalaries,
  setFixedSalary,
} from './fixedSalary';

export const salaryRoutes = new Hono<AppEnv>();

salaryRoutes.get(
  '/',
  requirePermission('salary_management'),
  async (c) => {
    const parsedQuery = parseQuery(c, salaryListQuerySchema);
    const query = salaryListQuerySchema.parse(parsedQuery);

    await ensureSalaryRecords(c.var.db);
    const result = await getSalaries(c.var.db, query);

    return list(
      c,
      result.rows,
      buildPageMeta(
        result.total,
        query.page,
        query.pageSize,
      ),
      {
        totals: result.totals,
        summary: result.summary,
        totalsApproximate: result.totalsApproximate,
      },
    );
  },
);

salaryRoutes.post(
  '/',
  requirePermission('salary_management'),
  async (c) => {
    const body = await parseBody(c, createSalaryBodySchema);

    // The automatic record comes first, so a one-off entry is added on top of it.
    await ensureSalaryRecords(c.var.db, { employeeId: body.employeeId });

    const salary = await createSalary(
      c.var.db,
      c.var.auth,
      body,
    );

    return created(c, salary);
  },
);

// Must stay above '/:id'.
salaryRoutes.get(
  '/fixed',
  requirePermission('salary_management'),
  async (c) => ok(c, await listFixedSalaries(c.var.db)),
);

salaryRoutes.put(
  '/fixed/:employeeId',
  requirePermission('salary_management'),
  async (c) => {
    const employeeId = parseParam(c, 'employeeId', salaryIdParamSchema);
    const body = await parseBody(c, fixedSalaryBodySchema);

    return ok(
      c,
      await setFixedSalary(c.var.db, c.var.auth, employeeId, body.monthlySalaryPaise),
    );
  },
);

// POST /api/salary/fixed-bulk
// The same fixed salary for up to BULK_HEAVY_BATCH_SIZE employees.
salaryRoutes.post(
  '/fixed-bulk',
  requirePermission('salary_management'),
  async (c) => {
    const body = await parseBody(c, bulkFixedSalaryBodySchema);

    return ok(
      c,
      await bulkSetFixedSalary(
        c.var.db,
        c.var.auth,
        body.employeeIds,
        body.monthlySalaryPaise,
      ),
    );
  },
);

// POST /api/salary/bulk-mark-paid
// Up to BULK_BATCH_SIZE records; the frontend sends bigger selections in chunks.
salaryRoutes.post(
  '/bulk-mark-paid',
  requirePermission('salary_management'),
  async (c) => {
    const body = await parseBody(c, bulkMarkPaidSalarySchema);

    return ok(
      c,
      await bulkMarkSalariesPaid(
        c.var.db,
        c.var.auth,
        body.ids,
        body.creditedDate,
        body.reason,
      ),
    );
  },
);

salaryRoutes.post(
  '/bulk-mark-pending',
  requirePermission('salary_management'),
  async (c) => {
    const body = await parseBody(c, bulkMarkPendingSalarySchema);

    return ok(
      c,
      await bulkMarkSalariesPending(c.var.db, c.var.auth, body.ids, body.reason),
    );
  },
);

salaryRoutes.post(
  '/bulk-cancel',
  requirePermission('salary_management'),
  async (c) => {
    const body = await parseBody(c, bulkSalaryReasonSchema);

    return ok(
      c,
      await bulkCancelSalaries(c.var.db, c.var.auth, body.ids, body.reason),
    );
  },
);

salaryRoutes.get(
  '/:id',
  requirePermission('salary_management'),
  async (c) => {
    const id = parseParam(c, 'id', salaryIdParamSchema);
    const salary = await getSalary(c.var.db, id);

    return ok(c, salary);
  },
);

salaryRoutes.patch(
  '/:id',
  requirePermission('salary_management'),
  async (c) => {
    const id = parseParam(c, 'id', salaryIdParamSchema);
    const body = await parseBody(c, updateSalaryBodySchema);

    const salary = await updateSalary(
      c.var.db,
      c.var.auth,
      id,
      body,
    );

    return ok(c, salary);
  },
);

salaryRoutes.post(
  '/:id/cancel',
  requirePermission('salary_management'),
  async (c) => {
    const id = parseParam(c, 'id', salaryIdParamSchema);
    const body = await parseBody(c, cancelSalaryBodySchema);

    const salary = await cancelSalary(
      c.var.db,
      c.var.auth,
      id,
      body.reason,
    );

    return ok(c, salary);
  },
);
