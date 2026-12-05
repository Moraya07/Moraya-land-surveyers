import { Hono } from 'hono';
import type { AppEnv } from '../../types/env';
import { ok } from '../../lib/response';
import { parseBody } from '../../lib/validate';
import { requireAuth } from '../../middleware/auth';
import { authRateLimit } from '../../middleware/rateLimit';
import {
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  resetPasswordSchema,
} from './schemas';
import {
  forgotPassword,
  login,
  logout,
  refresh,
  resetPassword,
} from './service';

export const authRoutes = new Hono<AppEnv>();

authRoutes.post(
  '/login',
  authRateLimit({ scope: 'login', byEmail: true }),
  async (c) => {
    const input = await parseBody(c, loginSchema);
    const result = await login(c.env, input);

    return ok(c, result);
  },
);

authRoutes.post('/refresh', async (c) => {
  const input = await parseBody(c, refreshSchema);
  const result = await refresh(c.env, input);

  return ok(c, result);
});

authRoutes.post('/logout', requireAuth, async (c) => {
  await logout(
    c.var.db,
    c.req.header('Authorization'),
  );

  return ok(c, null);
});

authRoutes.post(
  '/forgot-password',
  authRateLimit({ scope: 'forgot', byEmail: true }),
  async (c) => {
    const input = await parseBody(c, forgotPasswordSchema);
    const result = await forgotPassword(c.env, input);

    return ok(c, result);
  },
);

authRoutes.post(
  '/reset-password',
  authRateLimit({ scope: 'reset' }),
  async (c) => {
    const input = await parseBody(c, resetPasswordSchema);
    const result = await resetPassword(c.env, input);

    return ok(c, result);
  },
);
