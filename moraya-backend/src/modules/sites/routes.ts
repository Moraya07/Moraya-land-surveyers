
import { Hono } from 'hono';
import type { AppEnv } from '../../types/env';
import { ok, created, list } from '../../lib/response';
import { buildPageMeta } from '../../lib/pagination';
import {
  parseBody,
  parseParam,
  parseQuery,
} from '../../lib/validate';
import {
  requireAdmin,
  requirePermission,
} from '../../middleware/rbac';

import {
  siteIdParamSchema,
  siteListQuerySchema,
  siteClientsQuerySchema,
  createSiteSchema,
  updateSiteSchema,
  bulkSiteStatusSchema,
  updateSiteStatusSchema,
  siteRelatedListQuerySchema,
} from './schemas';

import {
  listSites,
  getSite,
  createSite,
  editSite,
  bulkChangeSiteStatus,
  changeSiteStatus,
  getSiteClients,
  getSiteSummary,
  getSiteWork,
  getSiteExpenses,
  getSiteIncome,
  getSiteHistory,
} from './service';

export const sitesRoutes = new Hono<AppEnv>();

// GET /api/sites/clients            -> all clients (old behaviour)
// GET /api/sites/clients?siteId=... -> only the clients of that site ([] if none)
sitesRoutes.get('/clients', requireAdmin(), async (c) => {
  const { siteId } = parseQuery(c, siteClientsQuerySchema);
  const clients = await getSiteClients(c.var.db, siteId);
  return ok(c, clients);
});

// GET /api/sites
sitesRoutes.get('/', requireAdmin(), async (c) => {
  const query = parseQuery(c, siteListQuerySchema);

  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 25;
  const sort = query.sort ?? 'srNo:desc';

  const result = await listSites(c.var.db, {
    ...query,
    sort,
    page,
    pageSize,
  });

  return list(
    c,
    result.rows,
    buildPageMeta(result.total, page, pageSize),
  );
});

// POST /api/sites
sitesRoutes.post(
  '/',
  requirePermission('site_management'),
  async (c) => {
    const input = await parseBody(c, createSiteSchema);

    const result = await createSite(c.var.db, c.var.auth, {
      ...input,
      status: input.status ?? 'ACTIVE',
    });

    return created(c, result);
  },
);

// GET /api/sites/:id/summary
sitesRoutes.get('/:id/summary', requireAdmin(), async (c) => {
  const siteId = parseParam(c, 'id', siteIdParamSchema);
  const result = await getSiteSummary(c.var.db, c.var.auth, siteId);

  return ok(c, result);
});

// GET /api/sites/:id/work
sitesRoutes.get(
  '/:id/work',
  requirePermission('work_expense_view', 'verification'),
  async (c) => {
    const siteId = parseParam(c, 'id', siteIdParamSchema);
    const query = parseQuery(c, siteRelatedListQuerySchema);

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;

    const result = await getSiteWork(c.var.db, siteId, {
      ...query,
      page,
      pageSize,
    });

    return list(
      c,
      result.rows,
      buildPageMeta(result.total, page, pageSize),
    );
  },
);

// GET /api/sites/:id/expenses
sitesRoutes.get(
  '/:id/expenses',
  requirePermission('work_expense_view', 'verification'),
  async (c) => {
    const siteId = parseParam(c, 'id', siteIdParamSchema);
    const query = parseQuery(c, siteRelatedListQuerySchema);

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;

    const result = await getSiteExpenses(c.var.db, siteId, {
      ...query,
      page,
      pageSize,
    });

    return list(
      c,
      result.rows,
      buildPageMeta(result.total, page, pageSize),
    );
  },
);

// GET /api/sites/:id/income
sitesRoutes.get(
  '/:id/income',
  requirePermission('income_management'),
  async (c) => {
    const siteId = parseParam(c, 'id', siteIdParamSchema);
    const query = parseQuery(c, siteRelatedListQuerySchema);

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;

    const result = await getSiteIncome(c.var.db, siteId, {
      ...query,
      page,
      pageSize,
    });

    return list(
      c,
      result.rows,
      buildPageMeta(result.total, page, pageSize),
    );
  },
);

// GET /api/sites/:id/history
sitesRoutes.get('/:id/history', requireAdmin(), async (c) => {
  const siteId = parseParam(c, 'id', siteIdParamSchema);
  const query = parseQuery(c, siteRelatedListQuerySchema);

  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 25;

  const result = await getSiteHistory(
    c.var.db,
    siteId,
    page,
    pageSize,
  );

  return list(
    c,
    result.rows,
    buildPageMeta(result.total, page, pageSize),
  );
});

// GET /api/sites/:id
sitesRoutes.get('/:id', requireAdmin(), async (c) => {
  const siteId = parseParam(c, 'id', siteIdParamSchema);
  const result = await getSite(c.var.db, siteId);

  return ok(c, result);
});

// PATCH /api/sites/:id
sitesRoutes.patch(
  '/:id',
  requirePermission('site_management'),
  async (c) => {
    const siteId = parseParam(c, 'id', siteIdParamSchema);
    const input = await parseBody(c, updateSiteSchema);

    const result = await editSite(
      c.var.db,
      c.var.auth,
      siteId,
      input,
    );

    return ok(c, result);
  },
);

// POST /api/sites/bulk-status
// Up to BULK_BATCH_SIZE sites; the frontend sends bigger selections in chunks.
sitesRoutes.post(
  '/bulk-status',
  requirePermission('site_management'),
  async (c) => {
    const input = await parseBody(c, bulkSiteStatusSchema);

    const result = await bulkChangeSiteStatus(
      c.var.db,
      c.var.auth,
      input.ids,
      input.status,
      input.reason ?? null,
    );

    return ok(c, result);
  },
);

// POST /api/sites/:id/status
sitesRoutes.post(
  '/:id/status',
  requirePermission('site_management'),
  async (c) => {
    const siteId = parseParam(c, 'id', siteIdParamSchema);
    const input = await parseBody(c, updateSiteStatusSchema);

    const result = await changeSiteStatus(
      c.var.db,
      c.var.auth,
      siteId,
      input,
    );

    return ok(c, result);
  },
);
