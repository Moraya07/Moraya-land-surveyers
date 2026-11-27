import { Hono } from 'hono';
import type { AppEnv } from '../../types/env';
import { ok } from '../../lib/response';
import { parseBody } from '../../lib/validate';
import { requireAuth } from '../../middleware/auth';
import {
  changePasswordSchema,
  updatePreferencesSchema,
} from './schemas';
import {
  changePassword,
  getMe,
  patchMe,
} from './service';

export const meRoutes = new Hono<AppEnv>();

meRoutes.use('*', requireAuth);

meRoutes.get('/', async (c) => {
  const result = await getMe(c.var.db, c.var.auth);

  return ok(c, result);
});

meRoutes.patch('/', async (c) => {
  const input = await parseBody(c, updatePreferencesSchema);
  const result = await patchMe(c.var.db, c.var.auth, input);

  return ok(c, result);
});

meRoutes.post('/change-password', async (c) => {
  const input = await parseBody(c, changePasswordSchema);

  const result = await changePassword(
    c.env,
    c.var.db,
    c.var.auth,
    input,
  );

  return ok(c, result);
});