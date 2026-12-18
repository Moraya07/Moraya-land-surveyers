import type { Context, MiddlewareHandler } from 'hono';

import type { AppEnv, RateLimitBinding } from '../types/env';

/**
 * Rate limiting for sign-in and password-reset endpoints.
 *
 * Production uses the Cloudflare Workers Rate Limiting bindings
 * (AUTH_IP_LIMITER and AUTH_ACCOUNT_LIMITER, see wrangler.toml), which are
 * shared by every Worker instance. When a binding is missing (local dev,
 * tests) a per-instance in-memory window is used instead. That fallback is
 * best effort only: each Worker instance keeps its own counters.
 */

const WINDOW_MS = 60_000;
const FALLBACK_IP_LIMIT = 30;
const FALLBACK_ACCOUNT_LIMIT = 10;
const FALLBACK_LEAD_LIMIT = 5;
const MAX_TRACKED_KEYS = 5_000;

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

function hitMemory(key: string, limit: number): boolean {
  const now = Date.now();

  if (buckets.size > MAX_TRACKED_KEYS) {
    for (const [bucketKey, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(bucketKey);
    }

    // Still too large: drop the oldest entries.
    if (buckets.size > MAX_TRACKED_KEYS) {
      let excess = buckets.size - MAX_TRACKED_KEYS;

      for (const bucketKey of buckets.keys()) {
        if (excess-- <= 0) break;
        buckets.delete(bucketKey);
      }
    }
  }

  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }

  existing.count += 1;
  return existing.count <= limit;
}

async function allow(
  binding: RateLimitBinding | undefined,
  key: string,
  fallbackLimit: number,
): Promise<boolean> {
  if (binding) {
    try {
      const { success } = await binding.limit({ key });
      return success;
    } catch {
      // If the limiter itself fails, fall back rather than lock everyone out.
    }
  }

  return hitMemory(key, fallbackLimit);
}

function clientIp(c: Context<AppEnv>): string {
  return (
    c.req.header('CF-Connecting-IP') ??
    c.req.header('X-Forwarded-For')?.split(',')[0]?.trim() ??
    'unknown'
  );
}

async function emailFromBody(
  c: Context<AppEnv>,
): Promise<string | null> {
  try {
    // Hono caches the parsed body, so the route can still read it.
    const body: unknown = await c.req.json();

    if (
      typeof body === 'object' &&
      body !== null &&
      typeof (body as { email?: unknown }).email === 'string'
    ) {
      const email = (body as { email: string }).email
        .trim()
        .toLowerCase();

      return email ? email.slice(0, 254) : null;
    }
  } catch {
    // Invalid JSON is reported by the route itself.
  }

  return null;
}

export interface AuthRateLimitOptions {
  /** Name of the endpoint group, used in limiter keys. */
  scope: string;
  /** Also limit per email address found in the JSON body. */
  byEmail?: boolean;
}

export function authRateLimit(
  options: AuthRateLimitOptions,
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const env = c.env;

    const ipAllowed = await allow(
      env?.AUTH_IP_LIMITER,
      `${options.scope}:ip:${clientIp(c)}`,
      FALLBACK_IP_LIMIT,
    );

    let accountAllowed = true;

    if (options.byEmail) {
      const email = await emailFromBody(c);

      if (email) {
        accountAllowed = await allow(
          env?.AUTH_ACCOUNT_LIMITER,
          `${options.scope}:email:${email}`,
          FALLBACK_ACCOUNT_LIMIT,
        );
      }
    }

    if (!ipAllowed || !accountAllowed) {
      c.header('Retry-After', '60');

      return c.json(
        {
          error: {
            code: 'RATE_LIMITED',
            message:
              'Too many attempts. Please wait a minute and try again.',
            requestId: c.get('requestId'),
          },
        },
        429,
      );
    }

    await next();
  };
}

/** The visitor IP as set by Cloudflare. Not taken from X-Forwarded-For, which a script can fake. */
export function leadClientIp(c: Context<AppEnv>): string {
  return c.req.header('CF-Connecting-IP') ?? 'unknown';
}

/** Public lead form: 5 requests per minute per IP (LEAD_IP_LIMITER, memory fallback). */
export function leadRateLimit(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const allowed = await allow(
      c.env?.LEAD_IP_LIMITER,
      `leads:ip:${leadClientIp(c)}`,
      FALLBACK_LEAD_LIMIT,
    );

    if (!allowed) {
      c.header('Retry-After', '60');

      return c.json(
        {
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many attempts. Please wait a minute and try again.',
            requestId: c.get('requestId'),
          },
        },
        429,
      );
    }

    await next();
  };
}

/** Test helper: forget all in-memory counters. */
export function resetRateLimitMemory(): void {
  buckets.clear();
}
