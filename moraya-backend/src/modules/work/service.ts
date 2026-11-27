
import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '../../lib/errors';
import type {
  WorkEntryListQuery,
} from './schemas';

import {
  getEmployeeNames,
  getWorkEntryRowById,
  getWorkEntryVersionRows,
  listWorkEntryRows,
  mapWorkEntryRow,
  mapWorkEntryVersion,
  type ActorRef,
  type WorkEntryDetail,
  type WorkEntryListItem,
} from './repo';

export type WorkEntryListInput = WorkEntryListQuery;

export interface WorkEntryListResult {
  rows: WorkEntryListItem[];
  total: number;
}

export async function listWorkEntries(
  db: SupabaseClient,
  input: WorkEntryListInput,
): Promise<WorkEntryListResult> {
  return listWorkEntryRows(db, input);
}

export async function getWorkEntry(
  db: SupabaseClient,
  id: string,
): Promise<WorkEntryDetail> {
  const row = await getWorkEntryRowById(db, id);

  if (!row || row.status === 'DRAFT') {
    throw AppError.notFound('Work entry');
  }

  const versionRows = await getWorkEntryVersionRows(db, id);

  const verifiedById =
    typeof row.verified_by === 'string'
      ? row.verified_by
      : null;

  const versionActorIds = versionRows
    .map((version) => version.actor_id)
    .filter(
      (actorId): actorId is string =>
        typeof actorId === 'string',
    );

  const actorIds = [
    ...(verifiedById ? [verifiedById] : []),
    ...versionActorIds,
  ];

  // Resolve all actor names in one query.
  const actorNames = await getEmployeeNames(db, actorIds);

  const listItem = mapWorkEntryRow(row);

  let verifiedBy: ActorRef | null = null;

  if (verifiedById) {
    const name = actorNames.get(verifiedById);

    if (name) {
      verifiedBy = {
        id: verifiedById,
        name,
      };
    }
  }

  return {
    ...listItem,
    verifiedBy,
    versions: versionRows.map((version) =>
      mapWorkEntryVersion(version, actorNames),
    ),
  };
}
