
import { Hono } from 'hono';
import type { AppEnv } from '../../types/env';
import { ok, list } from '../../lib/response';
import { parseBody, parseParam, parseQuery } from '../../lib/validate';
import { buildPageMeta } from '../../lib/pagination';
import { requireAuth } from '../../middleware/auth';
import { requireRole, PERMISSION_CATALOG } from '../../middleware/rbac';

import {
  userIdParamSchema,
  userListQuerySchema,
  promoteUserSchema,
  revokeSubAdminSchema,
  updateUserPermissionsSchema,
} from './schemas';

import {
  listUsers,
  getUser,
  promoteUser,
  revokeSubAdmin,
  updateUserPermissions,
} from './service';

export const usersRoutes = new Hono<AppEnv>();

// All user-management endpoints require MAIN_ADMIN.
// IMPORTANT: this router is mounted at '/api'. A wildcard use('*') here would
// become '/api/*' and run before every route registered after it, locking
// SUB_ADMIN and WORKER out of the whole API. Scope it to this router's paths.
for (const path of ['/users', '/users/*', '/permissions', '/permissions/*']) {
  usersRoutes.use(path, requireAuth, requireRole('MAIN_ADMIN'));
}

// GET /api/users
usersRoutes.get('/users', async (c) => {
  const query = parseQuery(c, userListQuerySchema);

  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 20;

  const result = await listUsers(c.var.db, {
    ...query,
    page,
    pageSize,
  });

  return list(
    c,
    result.rows,
    buildPageMeta(
      result.total,
      page,
      pageSize,
    ),
  );
});

// GET /api/users/:id
usersRoutes.get('/users/:id', async (c) => {
  const employeeId = parseParam(c, 'id', userIdParamSchema);

  const result = await getUser(c.var.db, employeeId);

  return ok(c, result);
});

// POST /api/users/:id/promote
usersRoutes.post('/users/:id/promote', async (c) => {
  const employeeId = parseParam(c, 'id', userIdParamSchema);
  const input = await parseBody(c, promoteUserSchema);

  const result = await promoteUser(
    c.var.db,
    c.var.auth,
    employeeId,
    input,
  );

  return ok(c, result);
});

// POST /api/users/:id/revoke-sub-admin
usersRoutes.post('/users/:id/revoke-sub-admin', async (c) => {
  const employeeId = parseParam(c, 'id', userIdParamSchema);
  const input = await parseBody(c, revokeSubAdminSchema);

  const result = await revokeSubAdmin(
    c.var.db,
    c.var.auth,
    employeeId,
    input.reason,
  );

  return ok(c, result);
});

// PUT /api/users/:id/permissions
usersRoutes.put('/users/:id/permissions', async (c) => {
  const employeeId = parseParam(c, 'id', userIdParamSchema);
  const input = await parseBody(c, updateUserPermissionsSchema);

  const result = await updateUserPermissions(
    c.var.db,
    c.var.auth,
    employeeId,
    input,
  );

  return ok(c, result);
});

// GET /api/permissions/catalog
usersRoutes.get('/permissions/catalog', (c) => {
  return ok(c, PERMISSION_CATALOG);
});
