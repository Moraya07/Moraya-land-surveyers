import { Hono } from 'hono';
import type { AppEnv } from '../../types/env';

import { created, list, ok } from '../../lib/response';
import { buildPageMeta } from '../../lib/pagination';
import { parseBody, parseParam, parseQuery } from '../../lib/validate';
import { requirePermission } from '../../middleware/rbac';

import {
  advanceIdParamSchema,
  advanceListQuerySchema,
  bulkDeleteAdvanceSchema,
  createAdvanceBodySchema,
  updateAdvanceBodySchema,
} from './schemas';
import {
  bulkDeleteAdvances,
  createAdvance,
  deleteAdvance,
  getAdvance,
  getAdvances,
  getMonthlyTotals,
  updateAdvance,
} from './service';
import { ensureSalaryRecords } from '../salary/fixedSalary';

export const advanceRoutes = new Hono<AppEnv>();
const guard = requirePermission('salary_management');

advanceRoutes.get('/', guard, async (c) => {
  const query = advanceListQuerySchema.parse(parseQuery(c, advanceListQuerySchema));
  const result = await getAdvances(c.var.db, query);

  return list(c, result.rows, buildPageMeta(result.total, query.page, query.pageSize), {
    totals: result.totals,
    totalsApproximate: result.totalsApproximate,
  });
});

// Must stay above '/:id'.
advanceRoutes.get('/monthly-summary', guard, async (c) => {
  const query = advanceListQuerySchema.parse(parseQuery(c, advanceListQuerySchema));
  await ensureSalaryRecords(c.var.db);
  const result = await getMonthlyTotals(c.var.db, query);

  return list(c, result.rows, buildPageMeta(result.total, query.page, query.pageSize), {
    totals: result.totals,
    totalsApproximate: result.totalsApproximate,
  });
});

// POST /api/advances/bulk-delete
advanceRoutes.post('/bulk-delete', guard, async (c) => {
  const body = await parseBody(c, bulkDeleteAdvanceSchema);
  return ok(c, await bulkDeleteAdvances(c.var.db, c.var.auth, body.ids));
});

advanceRoutes.post('/', guard, async (c) => {
  const body = await parseBody(c, createAdvanceBodySchema);
  return created(c, await createAdvance(c.var.db, c.var.auth, body));
});

advanceRoutes.get('/:id', guard, async (c) => {
  const id = parseParam(c, 'id', advanceIdParamSchema);
  return ok(c, await getAdvance(c.var.db, id));
});

advanceRoutes.patch('/:id', guard, async (c) => {
  const id = parseParam(c, 'id', advanceIdParamSchema);
  const body = await parseBody(c, updateAdvanceBodySchema);
  return ok(c, await updateAdvance(c.var.db, c.var.auth, id, body));
});

advanceRoutes.delete('/:id', guard, async (c) => {
  const id = parseParam(c, 'id', advanceIdParamSchema);
  return ok(c, await deleteAdvance(c.var.db, c.var.auth, id));
});
