
import { Hono } from 'hono';
import type { AppEnv } from '../../types/env';

import { ok, list } from '../../lib/response';
import { buildPageMeta } from '../../lib/pagination';
import { parseBody, parseParam, parseQuery } from '../../lib/validate';
import { requirePermission } from '../../middleware/rbac';

import {
  expenseIdParamSchema,
  expenseListQuerySchema,
  voidExpenseBodySchema,
} from './schemas';

import {
  getExpense,
  getExpenses,
  voidExpense,
} from './service';

export const expensesRoutes = new Hono<AppEnv>();

expensesRoutes.get(
  '/',
  requirePermission('work_expense_view', 'verification'),
  async (c) => {
    const parsedQuery = parseQuery(c, expenseListQuerySchema);
    const query = expenseListQuerySchema.parse(parsedQuery);

    const result = await getExpenses(c.var.db, query);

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

expensesRoutes.get(
  '/:id',
  requirePermission('work_expense_view', 'verification'),
  async (c) => {
    const id = parseParam(c, 'id', expenseIdParamSchema);
    const expense = await getExpense(c.var.db, id);

    return ok(c, expense);
  },
);

expensesRoutes.post(
  '/:id/void',
  requirePermission('verification'),
  async (c) => {
    const id = parseParam(c, 'id', expenseIdParamSchema);
    const body = await parseBody(c, voidExpenseBodySchema);

    const expense = await voidExpense(
      c.var.db,
      c.var.auth,
      id,
      body.reason,
    );

    return ok(c, expense);
  },
);
