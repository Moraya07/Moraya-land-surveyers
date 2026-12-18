import type { SupabaseClient } from '@supabase/supabase-js';

import { fromSupabaseError } from '../../lib/errors';

export interface LeadRow {
  name: string;
  phone: string;
  email: string | null;
  company: string | null;
  service: string;
  location: string;
  message: string | null;
  source_page: string | null;
  utm: Record<string, string> | null;
  ip_hash: string | null;
}

/** Saves one lead (status defaults to "new") and returns its id. */
export async function insertLead(db: SupabaseClient, row: LeadRow): Promise<string> {
  const { data, error } = await db.from('website_leads').insert(row).select('id').single();

  if (error) {
    throw fromSupabaseError(error);
  }

  return (data as { id: string }).id;
}
