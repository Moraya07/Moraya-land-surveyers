import { Hono } from 'hono';
import { z } from 'zod';

import type { AppEnv } from '../../types/env';

import { ok, created } from '../../lib/response';
import { parseBody, parseParam } from '../../lib/validate';
import { requirePermission } from '../../middleware/rbac';

import {
  cancelInvoicePaymentSchema,
  createInvoicePaymentSchema,
} from './paymentsSchemas';

import {
  cancelInvoicePayment,
  getInvoicePayments,
  recordInvoicePayment,
} from './paymentsService';

export const invoicePaymentsRoutes = new Hono<AppEnv>();

invoicePaymentsRoutes.get(
  '/:id/payments',
  requirePermission('billing_management'),
  async (c) => {
    const invoiceId = parseParam(c, 'id', z.string().uuid());

    const payments = await getInvoicePayments(
      c.var.db,
      invoiceId,
    );

    return ok(c, payments);
  },
);

invoicePaymentsRoutes.post(
  '/:id/payments',
  requirePermission('billing_management'),
  async (c) => {
    const invoiceId = parseParam(c, 'id', z.string().uuid());

    const body = await parseBody(
      c,
      createInvoicePaymentSchema,
    );

    const result = await recordInvoicePayment(
      c.var.db,
      c.var.auth,
      invoiceId,
      body,
    );

    return created(c, result);
  },
);

invoicePaymentsRoutes.post(
  '/:id/payments/:pid/cancel',
  requirePermission('billing_management'),
  async (c) => {
    const invoiceId = parseParam(c, 'id', z.string().uuid());
    const paymentId = parseParam(c, 'pid', z.string().uuid());

    const body = await parseBody(
      c,
      cancelInvoicePaymentSchema,
    );

    const result = await cancelInvoicePayment(
      c.var.db,
      c.var.auth,
      invoiceId,
      paymentId,
      body,
    );

    return ok(c, result);
  },
);