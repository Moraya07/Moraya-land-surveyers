
import { Hono } from 'hono';

import type { AppEnv } from '../../types/env';

import { ok, list } from '../../lib/response';
import { buildPageMeta } from '../../lib/pagination';
import { parseParam, parseQuery } from '../../lib/validate';
import { requirePermission } from '../../middleware/rbac';

import {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
  auditIdParamSchema,
  auditListQuerySchema,
} from './schemas';

import {
  getAuditLog,
  getAuditLogs,
} from './service';

export const auditRoutes = new Hono<AppEnv>();

auditRoutes.get(
  '/',
  requirePermission('audit_view'),
  async (c) => {
    const query = parseQuery(c, auditListQuerySchema);

    const result = await getAuditLogs(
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

auditRoutes.get(
  '/actions',
  requirePermission('audit_view'),
  async (c) => {
    return ok(c, {
      entityTypes: [...AUDIT_ENTITY_TYPES],
      actions: [...AUDIT_ACTIONS],
    });
  },
);

auditRoutes.get(
  '/:id',
  requirePermission('audit_view'),
  async (c) => {
    const id = parseParam(
      c,
      'id',
      auditIdParamSchema,
    );

    const auditLog = await getAuditLog(
      c.var.db,
      id,
    );

    return ok(c, auditLog);
  },
);
