
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  getAuditRowById,
  getAuditRows,
  type AuditItem,
} from './repo';

import type { AuditListQuery } from './schemas';

function scrubSensitiveValues(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => scrubSensitiveValues(item));
  }

  if (
    typeof value !== 'object' ||
    value === null
  ) {
    return value;
  }

  const result: Record<string, unknown> = {};

  for (const [key, nestedValue] of Object.entries(value)) {
    const normalizedKey = key.toLowerCase();

    if (
      normalizedKey.startsWith('aadhaar') ||
      normalizedKey.startsWith('password') ||
      normalizedKey.startsWith('token')
    ) {
      continue;
    }

    result[key] = scrubSensitiveValues(nestedValue);
  }

  return result;
}

function scrubAuditItem(item: AuditItem): AuditItem {
  return {
    ...item,
    oldValue: scrubSensitiveValues(item.oldValue),
    newValue: scrubSensitiveValues(item.newValue),
  };
}

export async function getAuditLogs(
  db: SupabaseClient,
  query: AuditListQuery,
): Promise<{
  rows: AuditItem[];
  total: number;
}> {
  const result = await getAuditRows(db, query);

  return {
    rows: result.rows.map(scrubAuditItem),
    total: result.total,
  };
}

export async function getAuditLog(
  db: SupabaseClient,
  id: string,
): Promise<AuditItem> {
  const item = await getAuditRowById(db, id);

  return scrubAuditItem(item);
}
