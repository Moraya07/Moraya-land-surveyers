
import { Hono } from 'hono';
import type { AppEnv } from '../../types/env';

import { ok, created, list } from '../../lib/response';
import { buildPageMeta } from '../../lib/pagination';
import { parseBody, parseParam, parseQuery } from '../../lib/validate';
import { requirePermission } from '../../middleware/rbac';

import { invoicePaymentsRoutes } from './paymentsRoutes';

import {
  cancelInvoiceBodySchema,
  createInvoiceBodySchema,
  invoiceIdParamSchema,
  invoiceListQuerySchema,
  issueInvoiceBodySchema,
  updateInvoiceBodySchema,
  visitSuggestionQuerySchema,
} from './schemas';

import {
  cancelInvoice,
  createInvoice,
  getInvoice,
  getInvoicePrintData,
  getInvoices,
  getVisitSuggestion,
  issueInvoiceRecord,
  updateInvoice,
} from './service';

export const invoicesRoutes = new Hono<AppEnv>();

invoicesRoutes.route('/', invoicePaymentsRoutes);

invoicesRoutes.get(
  '/',
  requirePermission('billing_management'),
  async (c) => {
    const parsedQuery = parseQuery(c, invoiceListQuerySchema);
    const query = invoiceListQuerySchema.parse(parsedQuery);

    const result = await getInvoices(c.var.db, query);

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

invoicesRoutes.post(
  '/',
  requirePermission('billing_management'),
  async (c) => {
    const body = await parseBody(c, createInvoiceBodySchema);

    const invoice = await createInvoice(
      c.var.db,
      c.var.auth,
      body,
    );

    return created(c, invoice);
  },
);

// Keep this static route before /:id.
invoicesRoutes.get(
  '/visit-suggestion',
  requirePermission('billing_management'),
  async (c) => {
    const parsedQuery = parseQuery(c, visitSuggestionQuerySchema);
    const query = visitSuggestionQuerySchema.parse(parsedQuery);

    const suggestion = await getVisitSuggestion(
      c.var.db,
      query,
    );

    return ok(c, suggestion);
  },
);

invoicesRoutes.get(
  '/:id/print',
  requirePermission('billing_management'),
  async (c) => {
    const id = parseParam(c, 'id', invoiceIdParamSchema);
    const printData = await getInvoicePrintData(c.var.db, id);

    return ok(c, printData);
  },
);

invoicesRoutes.get(
  '/:id',
  requirePermission('billing_management'),
  async (c) => {
    const id = parseParam(c, 'id', invoiceIdParamSchema);
    const invoice = await getInvoice(c.var.db, id);

    return ok(c, invoice);
  },
);

invoicesRoutes.patch(
  '/:id',
  requirePermission('billing_management'),
  async (c) => {
    const id = parseParam(c, 'id', invoiceIdParamSchema);
    const body = await parseBody(c, updateInvoiceBodySchema);

    const invoice = await updateInvoice(
      c.var.db,
      c.var.auth,
      id,
      body,
    );

    return ok(c, invoice);
  },
);

invoicesRoutes.post(
  '/:id/issue',
  requirePermission('billing_management'),
  async (c) => {
    const id = parseParam(c, 'id', invoiceIdParamSchema);
    await parseBody(c, issueInvoiceBodySchema);

    const invoice = await issueInvoiceRecord(
      c.var.db,
      c.var.auth,
      id,
    );

    return ok(c, invoice);
  },
);

invoicesRoutes.post(
  '/:id/cancel',
  requirePermission('billing_management'),
  async (c) => {
    const id = parseParam(c, 'id', invoiceIdParamSchema);
    const body = await parseBody(c, cancelInvoiceBodySchema);

    const invoice = await cancelInvoice(
      c.var.db,
      c.var.auth,
      id,
      body.reason,
    );

    return ok(c, invoice);
  },
);
