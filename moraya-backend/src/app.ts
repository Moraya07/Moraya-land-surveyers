import { Hono } from 'hono';
import { AppError } from './lib/errors';


import { requestId } from './middleware/requestId';
import type { AppEnv } from './types/env';
import { cors } from './middleware/cors';
import { onError, notFoundHandler } from './middleware/errorHandler';
import { registerRoutes } from './routes';

const app = new Hono<AppEnv>();

app.use('*', requestId);
app.use('*', cors());

app.use('*', async (c, next) => {
  if (c.req.path === '/api' || c.req.path.startsWith('/api/')) {
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
    c.header('Cache-Control', 'no-store');
  }

  await next();
});

app.use('*', async (c, next) => {
  const contentLength = Number(c.req.header('Content-Length') ?? 0);

  if (Number.isFinite(contentLength) && contentLength > 1_000_000) {
    throw AppError.tooLarge();
  }

  await next();
});

app.onError(onError);
app.notFound(notFoundHandler);

registerRoutes(app);

export { app };