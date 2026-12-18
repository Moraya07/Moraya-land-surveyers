import { Hono } from 'hono';

import { getAdminClient } from '../../lib/supabase';
import { created } from '../../lib/response';
import { parseBody } from '../../lib/validate';
import { leadClientIp, leadRateLimit } from '../../middleware/rateLimit';
import type { AppEnv } from '../../types/env';
import { createLeadSchema } from './schemas';
import { assertLeadOrigin, createLead } from './service';

/**
 * POST /api/public/leads  (no sign-in; called by the website form)
 * Order: origin check, rate limit, honeypot, validation, Turnstile (if enabled), save.
 */
export const leadsRoutes = new Hono<AppEnv>();

leadsRoutes.post(
  '/',
  async (c, next) => {
    assertLeadOrigin(c.env, c.req.header('Origin'));
    await next();
  },
  leadRateLimit(),
  async (c) => {
    // Honeypot: a filled "website" field means a bot. Answer as if it worked and save nothing.
    const raw: unknown = await c.req.json().catch(() => null);
    const trap = (raw as { website?: unknown } | null)?.website;

    if (typeof trap === 'string' && trap.trim() !== '') {
      return created(c, { id: crypto.randomUUID() });
    }

    const input = await parseBody(c, createLeadSchema);
    const lead = await createLead(c.env, getAdminClient(c.env), input, leadClientIp(c));

    return created(c, lead);
  },
);
