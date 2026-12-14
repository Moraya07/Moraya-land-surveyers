
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../types/env';
import { ok, created, list } from '../../lib/response';
import { parseBody, parseParam, parseQuery } from '../../lib/validate';
import { buildPageMeta } from '../../lib/pagination';
import { requireAuth } from '../../middleware/auth';
import {
  requirePermission,
  requireRole,
} from '../../middleware/rbac';

import {
  bulkEmployeeStatusSchema,
  createEmployeeSchema,
  employeeListQuerySchema,
  employeeLookupQuerySchema,
  employeeReasonSchema,
  reactivateEmployeeSchema,
  resetEmployeePasswordSchema,
  updateEmployeeSchema,
} from './schemas';

import {
  bulkChangeEmployeeStatus,
  changeEmployeeStatus,
  createEmployee,
  editEmployee,
  getEmployee,
  getEmployeeAuditHistory,
  getEmployeeLookup,
  getEmployees,
  resetEmployeePassword,
  revealEmployeeAadhaar,
} from './service';

const employeeIdSchema = z.string().uuid();

const historyQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
}).strict();

export const employeesRoutes = new Hono<AppEnv>();

// GET /api/employees/lookup
// Any authenticated user can access this endpoint.
// Optional ?role=WORKER keeps only that role.
// Optional ?forAssistant=true keeps only people who can be an assistant.
employeesRoutes.get(
  '/lookup',
  requireAuth,
  async (c) => {
    const query = parseQuery(
      c,
      employeeLookupQuerySchema,
    ) as z.output<typeof employeeLookupQuerySchema>;

    const result = await getEmployeeLookup(
      c.var.db,
      query.role,
      query.forAssistant === 'true',
    );

    return ok(c, result);
  },
);

// GET /api/employees
employeesRoutes.get(
  '/',
  requireAuth,
  requirePermission('employee_management'),
  async (c) => {
    const query = parseQuery(
      c,
      employeeListQuerySchema,
    ) as z.output<typeof employeeListQuerySchema>;

    const result = await getEmployees(
      c.var.db,
      query,
    );

    return list(
      c,
      result.rows,
      buildPageMeta(
        result.total,
        query.page,
        query.pageSize,
      ),
    );
  },
);

// POST /api/employees
employeesRoutes.post(
  '/',
  requireAuth,
  requirePermission('employee_management'),
  async (c) => {
    const input = await parseBody(
      c,
      createEmployeeSchema,
    ) as z.output<typeof createEmployeeSchema>;

    const result = await createEmployee(
      c.env,
      c.var.db,
      c.var.auth,
      input,
    );

    return created(c, result);
  },
);

// GET /api/employees/:id/history
employeesRoutes.get(
  '/:id/history',
  requireAuth,
  requirePermission('employee_management'),
  async (c) => {
    const employeeId = parseParam(
      c,
      'id',
      employeeIdSchema,
    );

    const query = parseQuery(
      c,
      historyQuerySchema,
    ) as z.output<typeof historyQuerySchema>;

    const result = await getEmployeeAuditHistory(
      c.var.db,
      c.var.auth,
      employeeId,
      query.page,
      query.pageSize,
    );

    return list(
      c,
      result.rows,
      buildPageMeta(
        result.total,
        query.page,
        query.pageSize,
      ),
    );
  },
);

// GET /api/employees/:id/aadhaar
// MAIN_ADMIN only.
employeesRoutes.get(
  '/:id/aadhaar',
  requireAuth,
  requireRole('MAIN_ADMIN'),
  async (c) => {
    const employeeId = parseParam(
      c,
      'id',
      employeeIdSchema,
    );

    const result = await revealEmployeeAadhaar(
      c.env,
      c.var.db,
      c.var.auth,
      employeeId,
    );

    c.header('Cache-Control', 'no-store');

    return ok(c, result);
  },
);

// POST /api/employees/bulk-status
// Up to BULK_HEAVY_BATCH_SIZE employees; the frontend sends chunks.
employeesRoutes.post(
  '/bulk-status',
  requireAuth,
  requirePermission('employee_management'),
  async (c) => {
    const input = await parseBody(c, bulkEmployeeStatusSchema);

    const result = await bulkChangeEmployeeStatus(
      c.env,
      c.var.db,
      c.var.auth,
      input.ids,
      input.action,
      input.reason ?? null,
    );

    return ok(c, result);
  },
);

// POST /api/employees/:id/deactivate
employeesRoutes.post(
  '/:id/deactivate',
  requireAuth,
  requirePermission('employee_management'),
  async (c) => {
    const employeeId = parseParam(
      c,
      'id',
      employeeIdSchema,
    );

    const input = await parseBody(
      c,
      employeeReasonSchema,
    );

    const result = await changeEmployeeStatus(
      c.env,
      c.var.db,
      c.var.auth,
      employeeId,
      'deactivate',
      input.reason,
    );

    return ok(c, result);
  },
);

// POST /api/employees/:id/reactivate
employeesRoutes.post(
  '/:id/reactivate',
  requireAuth,
  requirePermission('employee_management'),
  async (c) => {
    const employeeId = parseParam(
      c,
      'id',
      employeeIdSchema,
    );

    const input = await parseBody(
      c,
      reactivateEmployeeSchema,
    );

    const result = await changeEmployeeStatus(
      c.env,
      c.var.db,
      c.var.auth,
      employeeId,
      'reactivate',
      input.reason,
    );

    return ok(c, result);
  },
);

// POST /api/employees/:id/revoke
employeesRoutes.post(
  '/:id/revoke',
  requireAuth,
  requirePermission('employee_management'),
  async (c) => {
    const employeeId = parseParam(
      c,
      'id',
      employeeIdSchema,
    );

    const input = await parseBody(
      c,
      employeeReasonSchema,
    );

    const result = await changeEmployeeStatus(
      c.env,
      c.var.db,
      c.var.auth,
      employeeId,
      'revoke',
      input.reason,
    );

    return ok(c, result);
  },
);

// POST /api/employees/:id/reset-password
employeesRoutes.post(
  '/:id/reset-password',
  requireAuth,
  requirePermission('employee_management'),
  async (c) => {
    const employeeId = parseParam(
      c,
      'id',
      employeeIdSchema,
    );

    const input = await parseBody(
      c,
      resetEmployeePasswordSchema,
    );

    const result = await resetEmployeePassword(
      c.env,
      c.var.db,
      c.var.auth,
      employeeId,
      input.newPassword,
    );

    return ok(c, result);
  },
);

// GET /api/employees/:id
employeesRoutes.get(
  '/:id',
  requireAuth,
  requirePermission('employee_management'),
  async (c) => {
    const employeeId = parseParam(
      c,
      'id',
      employeeIdSchema,
    );

    const result = await getEmployee(
      c.var.db,
      c.var.auth,
      employeeId,
    );

    return ok(c, result);
  },
);

// PATCH /api/employees/:id
employeesRoutes.patch(
  '/:id',
  requireAuth,
  requirePermission('employee_management'),
  async (c) => {
    const employeeId = parseParam(
      c,
      'id',
      employeeIdSchema,
    );

    const input = await parseBody(
      c,
      updateEmployeeSchema,
    );

    const result = await editEmployee(
      c.env,
      c.var.db,
      c.var.auth,
      employeeId,
      input,
    );

    return ok(c, result);
  },
);
