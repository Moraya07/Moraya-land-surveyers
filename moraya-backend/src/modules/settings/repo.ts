import type { SupabaseClient } from '@supabase/supabase-js';

import { fromSupabaseError } from '../../lib/errors';

export interface SettingsRow {
  key: string;
  value: unknown;
  updated_by: string;
  updated_at: string;
}

export async function getSettingsRows(
  db: SupabaseClient,
): Promise<SettingsRow[]> {
  const { data, error } = await db
    .from('settings')
    .select('key, value, updated_by, updated_at')
    .in('key', ['company', 'bank', 'invoice']);

  if (error) {
    throw fromSupabaseError(error);
  }

  return (data ?? []) as unknown as SettingsRow[];
}

export async function upsertSetting(
  db: SupabaseClient,
  key: string,
  value: unknown,
  updatedBy: string,
): Promise<SettingsRow> {
  const { data, error } = await db
    .from('settings')
    .upsert(
      {
        key,
        value,
        updated_by: updatedBy,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: 'key',
      },
    )
    .select('key, value, updated_by, updated_at')
    .single();

  if (error) {
    throw fromSupabaseError(error);
  }

  return data as unknown as SettingsRow;
}