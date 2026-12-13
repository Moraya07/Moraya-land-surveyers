
import { Hono } from 'hono';
import type { AppEnv } from '../../types/env';
import { ok, created, list } from '../../lib/response';
import { parseBody, parseQuery, parseParam } from '../../lib/validate';
import {
  workerWorkListSchema,
  workerWorkCreateSchema,
  workerWorkUpdateSchema,
  workerSubmitSchema,
  workerCancelSchema,
  workerExpenseListSchema,
  workerSiteListSchema,
  workerSalaryListSchema,
  workerIdParamSchema,
} from './schemas';
import {
  listWork,
  getWork,
  createWork,
  updateWorkEntry,
  submitWork,
  cancelWork,
  listExpenses,
  getExpense,
  listSites,
  getSite,
  listSalary,
  getSalary,
} from './service';
import { ensureSalaryRecordsSafely } from '../salary/fixedSalary';

export const workerRoutes = new Hono<AppEnv>();

// Self-service endpoints: any authenticated employee, scoped to their own data (auth.employeeId).
workerRoutes.get('/work', async (c) => {
  const query = parseQuery(c, workerWorkListSchema);
  const result = await listWork(c.var.db, c.var.auth, query);
  return list(c, result.rows, {
    page: query.page,
    pageSize: query.pageSize,
    total: result.total,
    totalPages: Math.ceil(result.total / query.pageSize),
  });
});

workerRoutes.post('/work', async (c) => {
  const body = await parseBody(c, workerWorkCreateSchema);
  const result = await createWork(c.var.db, c.var.auth, body);
  return created(c, result);
});

workerRoutes.get('/work/:id', async (c) => {
  const id = parseParam(c, 'id', workerIdParamSchema.shape.id);
  return ok(c, await getWork(c.var.db, c.var.auth, id));
});

workerRoutes.patch('/work/:id', async (c) => {
  const id = parseParam(c, 'id', workerIdParamSchema.shape.id);
  const body = await parseBody(c, workerWorkUpdateSchema);
  return ok(c, await updateWorkEntry(c.var.db, c.var.auth, id, body));
});

workerRoutes.post('/work/:id/submit', async (c) => {
  const id = parseParam(c, 'id', workerIdParamSchema.shape.id);
  await parseBody(c, workerSubmitSchema);
  return ok(c, await submitWork(c.var.db, c.var.auth, id));
});

workerRoutes.post('/work/:id/cancel', async (c) => {
  const id = parseParam(c, 'id', workerIdParamSchema.shape.id);
  const body = await parseBody(c, workerCancelSchema);
  return ok(c, await cancelWork(c.var.db, c.var.auth, id, body));
});

workerRoutes.get('/expenses', async (c) => {
  const query = parseQuery(c, workerExpenseListSchema);
  const result = await listExpenses(c.var.db, c.var.auth, query);
  return list(c, result.rows, {
    page: query.page,
    pageSize: query.pageSize,
    total: result.total,
    totalPages: Math.ceil(result.total / query.pageSize),
  }, { totals: result.totals });
});

workerRoutes.get('/expenses/:id', async (c) => {
  const id = parseParam(c, 'id', workerIdParamSchema.shape.id);
  return ok(c, await getExpense(c.var.db, c.var.auth, id));
});

workerRoutes.get('/sites', async (c) => {
  const query = parseQuery(c, workerSiteListSchema);
  const result = await listSites(c.var.db, c.var.auth, query);
  return list(c, result.rows, {
    page: query.page,
    pageSize: query.pageSize,
    total: result.total,
    totalPages: Math.ceil(result.total / query.pageSize),
  });
});

workerRoutes.get('/sites/:id', async (c) => {
  const id = parseParam(c, 'id', workerIdParamSchema.shape.id);
  return ok(c, await getSite(c.var.db, c.var.auth, id));
});

workerRoutes.get('/salary', async (c) => {
  const query = parseQuery(c, workerSalaryListSchema);
  if (c.var.auth.salaryVisible) {
    await ensureSalaryRecordsSafely(c.var.db, { employeeId: c.var.auth.employeeId });
  }
  const result = await listSalary(c.var.db, c.var.auth, query);
  return list(c, result.rows, {
    page: query.page,
    pageSize: query.pageSize,
    total: result.total,
    totalPages: Math.ceil(result.total / query.pageSize),
  });
});

workerRoutes.get('/salary/:id', async (c) => {
  const id = parseParam(c, 'id', workerIdParamSchema.shape.id);
  return ok(c, await getSalary(c.var.db, c.var.auth, id));
});
