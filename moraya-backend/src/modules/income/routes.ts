
import { Hono } from 'hono';
import type { AppEnv } from '../../types/env';

import { ok, created, list } from '../../lib/response';
import { buildPageMeta } from '../../lib/pagination';
import { parseBody, parseParam, parseQuery } from '../../lib/validate';
import { requirePermission } from '../../middleware/rbac';

import {
  bulkReceiveIncomeSchema,
  cancelIncomeBodySchema,
  createIncomeBodySchema,
  incomeIdParamSchema,
  incomeListQuerySchema,
  updateIncomeBodySchema,
} from './schemas';

import {
  bulkReceiveIncomes,
  cancelIncome,
  createIncome,
  getIncome,
  getIncomes,
  updateIncome,
} from './service';

export const incomeRoutes = new Hono<AppEnv>();

incomeRoutes.get(
  '/',
  requirePermission('income_management'),
  async (c) => {
    const parsedQuery = parseQuery(c, incomeListQuerySchema);
    const query = incomeListQuerySchema.parse(parsedQuery);

    const result = await getIncomes(c.var.db, query);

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
        totalsApproximate: result.totalsApproximate,
      },
    );
  },
);

incomeRoutes.post(
  '/',
  requirePermission('income_management'),
  async (c) => {
    const body = await parseBody(c, createIncomeBodySchema);

    const income = await createIncome(
      c.var.db,
      c.var.auth,
      body,
    );

    return created(c, income);
  },
);

// POST /api/income/bulk-receive
// Up to BULK_BATCH_SIZE records; the frontend sends bigger selections in chunks.
incomeRoutes.post(
  '/bulk-receive',
  requirePermission('income_management'),
  async (c) => {
    const body = await parseBody(c, bulkReceiveIncomeSchema);

    return ok(
      c,
      await bulkReceiveIncomes(
        c.var.db,
        c.var.auth,
        body.ids,
        body.incomeDate,
        body.reason,
      ),
    );
  },
);

incomeRoutes.get(
  '/:id',
  requirePermission('income_management'),
  async (c) => {
    const id = parseParam(c, 'id', incomeIdParamSchema);
    const income = await getIncome(c.var.db, id);

    return ok(c, income);
  },
);

incomeRoutes.patch(
  '/:id',
  requirePermission('income_management'),
  async (c) => {
    const id = parseParam(c, 'id', incomeIdParamSchema);
    const body = await parseBody(c, updateIncomeBodySchema);

    const income = await updateIncome(
      c.var.db,
      c.var.auth,
      id,
      body,
    );

    return ok(c, income);
  },
);

incomeRoutes.post(
  '/:id/cancel',
  requirePermission('income_management'),
  async (c) => {
    const id = parseParam(c, 'id', incomeIdParamSchema);
    const body = await parseBody(c, cancelIncomeBodySchema);

    const income = await cancelIncome(
      c.var.db,
      c.var.auth,
      id,
      body.reason,
    );

    return ok(c, income);
  },
);
