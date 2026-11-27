
import { Hono } from 'hono';
import type { AppEnv } from '../../types/env';
import { list, ok } from '../../lib/response';
import { buildPageMeta } from '../../lib/pagination';
import {
  parseParam,
  parseQuery,
} from '../../lib/validate';
import { requirePermission } from '../../middleware/rbac';

import {
  workEntryIdParamSchema,
  workEntryListQuerySchema,
} from './schemas';

import {
  getWorkEntry,
  listWorkEntries,
} from './service';

export const workRoutes = new Hono<AppEnv>();

// GET /api/work-entries
workRoutes.get(
  '/',
  requirePermission('work_expense_view', 'verification'),
  async (c) => {
    const query = parseQuery(c, workEntryListQuerySchema);

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const sort = query.sort ?? 'workDate:desc';

    const result = await listWorkEntries(c.var.db, {
      ...query,
      page,
      pageSize,
      sort,
    });

    return list(
      c,
      result.rows,
      buildPageMeta(result.total, page, pageSize),
    );
  },
);

// GET /api/work-entries/:id
workRoutes.get(
  '/:id',
  requirePermission('work_expense_view', 'verification'),
  async (c) => {
    const id = parseParam(
      c,
      'id',
      workEntryIdParamSchema,
    );

    const result = await getWorkEntry(c.var.db, id);

    return ok(c, result);
  },
);
