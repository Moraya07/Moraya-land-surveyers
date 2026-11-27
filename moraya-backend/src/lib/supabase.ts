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

export function getAdminClient(
  env: Env,
): SupabaseClient {
  return createClient(
    env.SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    AUTH_OPTIONS,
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