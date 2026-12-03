import { cors as honoCors } from 'hono/cors';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../types/env';

export const cors: MiddlewareHandler<AppEnv> = async (
  c,
  next,
) => {
  const allowedOrigins = (c.env?.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  const middleware = honoCors({
    origin: (origin) =>
      allowedOrigins.includes(origin)
        ? origin
        : undefined,

    allowMethods: [
      'GET',
      'POST',
      'PUT',
      'PATCH',
      'DELETE',
      'OPTIONS',
    ],

    allowHeaders: [
      'Authorization',
      'Content-Type',
      'If-None-Match',
    ],

    exposeHeaders: [
      'X-Request-Id',
      'Content-Disposition',
      'ETag',
    ],

    maxAge: 86400,
  });

  return middleware(c, next);
};