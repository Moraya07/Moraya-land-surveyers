import {
  createClient,
  type SupabaseClient,
} from '@supabase/supabase-js';

import type { Env } from '../types/env';

const AUTH_OPTIONS = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
} as const;

// Outside production, print every failed Supabase request (status and
// response body) to the server log. Nothing is sent to the browser.
function loggingFetch(env: Env): typeof fetch {
  if (env.ENVIRONMENT === 'production') return fetch;

  return async (input, init) => {
    const target =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url;

    let path = target;

    try {
      path = new URL(target).pathname;
    } catch {
      // keep the raw value
    }

    try {
      const response = await fetch(input, init);

      if (!response.ok) {
        const body = await response.clone().text();

        console.error('[supabase]', response.status, path, body.slice(0, 600));
      }

      return response;
    } catch (error) {
      console.error(
        '[supabase] request failed',
        path,
        error instanceof Error ? error.message : String(error),
      );

      throw error;
    }
  };
}

export function getAdminClient(
  env: Env,
): SupabaseClient {
  return createClient(
    env.SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      ...AUTH_OPTIONS,
      global: { fetch: loggingFetch(env) },
    },
  );
}

export function getAnonClient(
  env: Env,
): SupabaseClient {
  return createClient(
    env.SUPABASE_URL,
    env.SUPABASE_ANON_KEY,
    AUTH_OPTIONS,
  );
}