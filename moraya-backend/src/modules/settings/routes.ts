import { Hono } from 'hono';
import { AppError } from '../../lib/errors';
import { requireAdmin } from '../../middleware/rbac';
import {
  getSignatureInfo,
  loadSignatureImage,
  makeSignatureEtag,
  MAX_SIGNATURE_BYTES,
  removeSignature,
  saveSignature,
} from './signature';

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

// PUT /api/settings/signature  (raw image bytes, max 512 KB)
settingsRoutes.put('/signature', async (c) => {
  const declaredLength = Number(c.req.header('Content-Length') ?? 0);

  if (
    Number.isFinite(declaredLength) &&
    declaredLength > MAX_SIGNATURE_BYTES + 1024
  ) {
    throw AppError.tooLarge(
      'Signature image must be 512 KB or smaller.',
      'SIGNATURE_TOO_LARGE',
    );
  }

  const bytes = new Uint8Array(await c.req.arrayBuffer());

  const saved = await saveSignature(
    c.var.db,
    c.var.auth,
    bytes,
    c.req.header('Content-Type'),
  );

  return ok(c, saved);
});

// DELETE /api/settings/signature
settingsRoutes.delete('/signature', async (c) => {
  await removeSignature(c.var.db, c.var.auth);

  return ok(c, { signature: null });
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

/**
 * GET /api/signature: the signature image, for every admin (invoice and report
 * screens need to show it). Uploading and removing stay Main Admin only.
 */
export const signatureRoutes = new Hono<AppEnv>();

signatureRoutes.use('*', requireAdmin());

signatureRoutes.get('/', async (c) => {
  const info = await getSignatureInfo(c.var.db);

  if (!info) {
    throw AppError.notFound('Signature');
  }

  const etag = makeSignatureEtag(info.updatedAt);
  const headers = {
    ETag: etag,
    'Cache-Control': 'private, no-cache',
    'X-Content-Type-Options': 'nosniff',
  };

  if (c.req.header('If-None-Match')?.trim() === etag) {
    return c.body(null, 304, headers);
  }

  const image = await loadSignatureImage(c.var.db);

  if (!image) {
    throw AppError.notFound('Signature');
  }

  return c.body(image.bytes, 200, {
    ...headers,
    'Content-Type': image.contentType,
  });
});
