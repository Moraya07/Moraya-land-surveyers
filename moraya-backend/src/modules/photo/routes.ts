import { Hono, type Context } from 'hono';
import { z } from 'zod';

import type { AppEnv } from '../../types/env';
import { AppError } from '../../lib/errors';
import { ok } from '../../lib/response';
import { parseParam } from '../../lib/validate';
import { requireAuth } from '../../middleware/auth';
import { MAX_PHOTO_BYTES } from './image';
import { loadPhoto, removePhoto, savePhoto } from './service';

const employeeIdSchema = z.string().uuid();

export const photoRoutes = new Hono<AppEnv>();

function photoHeaders(etag: string): Record<string, string> {
  return {
    ETag: etag,
    'Cache-Control': 'private, no-cache',
    Vary: 'Authorization',
    'X-Content-Type-Options': 'nosniff',
  };
}

async function sendPhoto(
  c: Context<AppEnv>,
  employeeId: string,
) {
  const result = await loadPhoto(
    c.var.db,
    c.var.auth,
    employeeId,
    c.req.header('If-None-Match'),
  );

  if ('notModified' in result) {
    return c.body(null, 304, photoHeaders(result.etag));
  }

  return c.body(result.body, 200, {
    ...photoHeaders(result.etag),
    'Content-Type': result.contentType,
  });
}

// PUT /api/me/photo  (raw image bytes, max 512 KB)
photoRoutes.put('/me/photo', requireAuth, async (c) => {
  const declaredLength = Number(c.req.header('Content-Length') ?? 0);

  if (
    Number.isFinite(declaredLength) &&
    declaredLength > MAX_PHOTO_BYTES + 1024
  ) {
    throw AppError.tooLarge(
      'Photo must be 512 KB or smaller.',
      'PHOTO_TOO_LARGE',
    );
  }

  const bytes = new Uint8Array(await c.req.arrayBuffer());

  const result = await savePhoto(
    c.var.db,
    c.var.auth,
    bytes,
    c.req.header('Content-Type'),
  );

  return ok(c, result);
});

// DELETE /api/me/photo
photoRoutes.delete('/me/photo', requireAuth, async (c) => {
  const result = await removePhoto(c.var.db, c.var.auth);

  return ok(c, result);
});

// GET /api/me/photo
photoRoutes.get('/me/photo', requireAuth, (c) =>
  sendPhoto(c, c.var.auth.employeeId),
);

// GET /api/employees/:id/photo  (self, or any admin)
photoRoutes.get('/employees/:id/photo', requireAuth, (c) =>
  sendPhoto(c, parseParam(c, 'id', employeeIdSchema)),
);
