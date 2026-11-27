
import type { SupabaseClient } from '@supabase/supabase-js';

import { AppError, fromSupabaseError } from '../../lib/errors';

import type { AuditListQuery } from './schemas';

const IST_OFFSET_MS = 19_800_000;

interface AuditRow {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  old_value: unknown;
  new_value: unknown;
  reason: string | null;
  created_at: string;
}

interface EmployeeActorRow {
  id: string;
  name: string;
}

export interface ActorRef {
  id: string;
  name: string;
}

export interface AuditItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  actor: ActorRef | null;
  oldValue: unknown;
  newValue: unknown;
  reason: string | null;
  createdAt: string;
}

function istStartUtc(date: string): string {
  const [year, month, day] = date.split('-').map(Number);

  const timestamp =
    Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1) -
    IST_OFFSET_MS;

  return new Date(timestamp).toISOString();
}

function istDayAfterStartUtc(date: string): string {
  const [year, month, day] = date.split('-').map(Number);

  const timestamp =
    Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + 1) -
    IST_OFFSET_MS;

  return new Date(timestamp).toISOString();
}

function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

async function getActors(
  db: SupabaseClient,
  actorIds: string[],
): Promise<Map<string, ActorRef>> {
  const uniqueIds = [...new Set(actorIds)];

  if (uniqueIds.length === 0) {
    return new Map();
  }

  const { data, error } = await db
    .from('employees')
    .select('id, name')
    .in('id', uniqueIds);

  if (error) {
    throw fromSupabaseError(error);
  }

  const employees = (data ?? []) as unknown as EmployeeActorRow[];
  const actors = new Map<string, ActorRef>();

  for (const employee of employees) {
    actors.set(employee.id, {
      id: employee.id,
      name: employee.name,
    });
  }

  return actors;
}

function mapAuditRow(
  row: AuditRow,
  actors: Map<string, ActorRef>,
): AuditItem {
  return {
    id: row.id,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    summary: row.summary,
    actor: row.actor_id
      ? actors.get(row.actor_id) ?? null
      : null,
    oldValue: row.old_value ?? null,
    newValue: row.new_value ?? null,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

export async function getAuditRows(
  db: SupabaseClient,
  query: AuditListQuery,
): Promise<{
  rows: AuditItem[];
  total: number;
}> {
  const fromIndex = (query.page - 1) * query.pageSize;
  const toIndex = fromIndex + query.pageSize - 1;

  let request = db
    .from('audit_logs')
    .select(
      'id, actor_id, action, entity_type, entity_id, summary, old_value, new_value, reason, created_at',
      { count: 'exact' },
    );

  if (query.entityType) {
    request = request.eq('entity_type', query.entityType);
  }

  if (query.entityId) {
    request = request.eq('entity_id', query.entityId);
  }

  if (query.action) {
    request = request.eq('action', query.action);
  }

  if (query.actorId) {
    request = request.eq('actor_id', query.actorId);
  }

  if (query.from) {
    request = request.gte(
      'created_at',
      istStartUtc(query.from),
    );
  }

  if (query.to) {
    request = request.lt(
      'created_at',
      istDayAfterStartUtc(query.to),
    );
  }

  if (query.q) {
    request = request.ilike(
      'summary',
      `%${escapeIlike(query.q)}%`,
    );
  }

  const { data, error, count } = await request
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(fromIndex, toIndex);

  if (error) {
    throw fromSupabaseError(error);
  }

  const rows = (data ?? []) as unknown as AuditRow[];
  const actors = await getActors(
    db,
    rows
      .map((row) => row.actor_id)
      .filter((id): id is string => id !== null),
  );

  return {
    rows: rows.map((row) => mapAuditRow(row, actors)),
    total: count ?? 0,
  };
}

export async function getAuditRowById(
  db: SupabaseClient,
  id: string,
): Promise<AuditItem> {
  const { data, error } = await db
    .from('audit_logs')
    .select(
      'id, actor_id, action, entity_type, entity_id, summary, old_value, new_value, reason, created_at',
    )
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    throw AppError.notFound('Audit log');
  }

  const row = data as unknown as AuditRow;

  const actors = await getActors(
    db,
    row.actor_id ? [row.actor_id] : [],
  );

  return mapAuditRow(row, actors);
}
