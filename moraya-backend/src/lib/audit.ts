
import type { SupabaseClient } from '@supabase/supabase-js';

import { AppError } from './errors';

export type AuditEntry = {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  oldValue?: unknown;
  newValue?: unknown;
  reason?: string | null;
};

/**
 * Returns true for keys that must never be persisted
 * inside audit old_value or new_value.
 */
function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase();

  return (
    normalized.startsWith('aadhaar') ||
    normalized.startsWith('password') ||
    normalized.startsWith('token') ||
    normalized.includes('secret')
  );
}

/**
 * Deep-clones JSON-compatible values while removing sensitive keys.
 *
 * Arrays are recursively scrubbed.
 * Primitive values are returned unchanged.
 */
function scrubSensitive(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => scrubSensitive(item));
  }

  if (
    value === null ||
    typeof value !== 'object'
  ) {
    return value;
  }

  const result: Record<string, unknown> = {};

  for (const [key, nestedValue] of Object.entries(value)) {
    if (isSensitiveKey(key)) {
      continue;
    }

    result[key] = scrubSensitive(nestedValue);
  }

  return result;
}

/**
 * Writes an audit record.
 *
 * Sensitive fields are removed from oldValue and newValue
 * before the database insert.
 */
export async function writeAudit(
  db: SupabaseClient,
  entry: AuditEntry,
): Promise<void> {
  const oldValue = scrubSensitive(entry.oldValue);
  const newValue = scrubSensitive(entry.newValue);

  const { error } = await db
    .from('audit_logs')
    .insert({
      actor_id: entry.actorId,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId,
      summary: entry.summary,
      old_value: oldValue ?? null,
      new_value: newValue ?? null,
      reason: entry.reason ?? null,
    });

  if (error) {
    throw AppError.internal();
  }
}

/**
 * Formats a human-readable audit summary.
 *
 * When both from and to are supplied:
 * "Admin changed Site Income: ABC Site, 20,000 to 25,000"
 *
 * When either is absent:
 * "Admin created Site: ABC Site"
 */
export function formatAuditSummary(parts: {
  actorName: string;
  verb: string;
  target: string;
  from?: string;
  to?: string;
}): string {
  const base = `${parts.actorName} ${parts.verb} ${parts.target}`;

  if (
    parts.from !== undefined &&
    parts.to !== undefined
  ) {
    return `${base}: ${parts.from} to ${parts.to}`;
  }

  return base;
}
