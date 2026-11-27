import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../types/env';

export const requestId: MiddlewareHandler<AppEnv> = async (
  c,
  next,
) => {
  const id = crypto.randomUUID();

  c.set('requestId', id);
  c.header('X-Request-Id', id);

  await next();

  c.header('X-Request-Id', id);
};