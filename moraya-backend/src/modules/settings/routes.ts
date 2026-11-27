import { Hono } from 'hono';

import type { AppEnv } from '../../types/env';

import { ok } from '../../lib/response';
import { parseBody } from '../../lib/validate';
import { requireRole } from '../../middleware/rbac';

import {
  bankSettingsSchema,
  companySettingsSchema,
  invoiceSettingsSchema,
} from './schemas';

import {
  getSettings,
  updateBankSettings,
  updateCompanySettings,
  updateInvoiceSettings,
} from './service';

export const settingsRoutes = new Hono<AppEnv>();

settingsRoutes.use('*', requireRole('MAIN_ADMIN'));

settingsRoutes.get('/', async (c) => {
  const settings = await getSettings(c.var.db);

  return ok(c, settings);
});

settingsRoutes.put('/company', async (c) => {
  const body = await parseBody(
    c,
    companySettingsSchema,
  );

  const saved = await updateCompanySettings(
    c.var.db,
    c.var.auth,
    body,
  );

  return ok(c, saved);
});

settingsRoutes.put('/bank', async (c) => {
  const body = await parseBody(
    c,
    bankSettingsSchema,
  );

  const saved = await updateBankSettings(
    c.var.db,
    c.var.auth,
    body,
  );

  return ok(c, saved);
});

settingsRoutes.put('/invoice', async (c) => {
  const body = await parseBody(
    c,
    invoiceSettingsSchema,
  );

  const saved = await updateInvoiceSettings(
    c.var.db,
    c.var.auth,
    body,
  );

  return ok(c, saved);
});