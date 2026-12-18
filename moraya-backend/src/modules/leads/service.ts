import type { SupabaseClient } from '@supabase/supabase-js';

import { AppError } from '../../lib/errors';
import type { Env } from '../../types/env';
import { insertLead } from './repo';
import type { CreateLeadInput } from './schemas';

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/**
 * Origins that may post a lead. The Origin header can be faked by a script, so
 * this only stops other websites from using the form. The real defences are the
 * rate limit, the honeypot and (when enabled) Turnstile.
 */
export function allowedLeadOrigins(env: Env): string[] {
  const origins = ['https://morayalandsurveyors.com'];

  if (env.ENVIRONMENT !== 'production') {
    origins.push('http://localhost:5173');
  }

  return origins;
}

export function assertLeadOrigin(env: Env, origin: string | undefined): void {
  if (!origin || !allowedLeadOrigins(env).includes(origin)) {
    throw AppError.forbidden('This request is not allowed from this website.');
  }
}

/** HMAC-SHA-256 of the IP, as lowercase hex. Returns null when no secret is set. The raw IP is never stored. */
export async function hashIp(env: Env, ip: string): Promise<string | null> {
  if (!env.LEAD_HASH_SECRET) return null;

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.LEAD_HASH_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(ip));

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/** Only when TURNSTILE_SECRET_KEY is set: the token is required and must pass Cloudflare's check. */
export async function verifyTurnstile(
  env: Env,
  token: string | undefined,
  ip: string,
): Promise<void> {
  if (!env.TURNSTILE_SECRET_KEY) return;

  if (!token) {
    throw AppError.validation({ turnstileToken: ['Please complete the verification.'] });
  }

  let passed = false;

  try {
    const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token });
    if (ip !== 'unknown') form.set('remoteip', ip);

    const response = await fetch(SITEVERIFY_URL, { method: 'POST', body: form });
    const result = (await response.json()) as { success?: boolean };
    passed = result.success === true;
  } catch {
    // Fail closed: if the check cannot run, nothing is saved.
    throw new AppError('SERVICE_UNAVAILABLE', 503, 'Verification is not available right now. Please call or WhatsApp us.');
  }

  if (!passed) {
    throw AppError.forbidden('Verification failed. Please try again.');
  }
}

export async function createLead(
  env: Env,
  db: SupabaseClient,
  input: CreateLeadInput,
  ip: string,
): Promise<{ id: string }> {
  await verifyTurnstile(env, input.turnstileToken, ip);

  const utm = input.utm
    ? Object.fromEntries(Object.entries(input.utm).filter(([, value]) => !!value))
    : null;

  const id = await insertLead(db, {
    name: input.name,
    phone: input.phone,
    email: input.email ?? null,
    company: input.company ?? null,
    service: input.service,
    location: input.location,
    message: input.message ?? null,
    source_page: input.sourcePage ?? null,
    utm: utm && Object.keys(utm).length ? (utm as Record<string, string>) : null,
    ip_hash: await hashIp(env, ip),
  });

  return { id };
}
