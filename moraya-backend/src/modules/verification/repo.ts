
import type { SupabaseClient } from '@supabase/supabase-js';
import type { VerificationStatus } from '../../types/env';
import { AppError, fromSupabaseError } from '../../lib/errors';
import {
  mapWorkEntryRow,
  type WorkEntryListItem,
} from '../work/repo';
import type { VerificationQueueQuery } from './schemas';

type DbRecord = Record<string, unknown>;

export interface VerificationQueueItem extends WorkEntryListItem {
  canVerify: boolean;
}

export interface VerificationQueueResult {
  rows: VerificationQueueItem[];
  total: number;
}

export interface ReviewEntry {
  id: string;
  entryNo: string;
  status: VerificationStatus;
  surveyorId: string;
  createdBy: string | null;
  surveyorName: string;
  siteName: string;
}

function asRecord(value: unknown): DbRecord {
  if (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  ) {
    return value as DbRecord;
  }

  return {};
}

function asRelation(value: unknown): DbRecord | null {
  if (Array.isArray(value)) {
    return value.length > 0 ? asRecord(value[0]) : null;
  }

  if (typeof value === 'object' && value !== null) {
    return asRecord(value);
  }

  return null;
}

function requiredString(
  record: DbRecord,
  key: string,
): string {
  const value = record[key];

  if (typeof value !== 'string') {
    throw AppError.internal();
  }

  return value;
}

function nullableString(
  record: DbRecord,
  key: string,
): string | null {
  const value = record[key];

  return typeof value === 'string' ? value : null;
}

const VERIFICATION_SELECT =
  '*, site:sites!site_id(id,name,client_name), surveyor:employees!surveyor_id(id,name,employee_code), assistant:employees!assistant_id(id,name,employee_code), expense:expenses(id,expense_no,amount_paise,category,status)';

export async function listPendingVerificationRows(
  db: SupabaseClient,
  filters: VerificationQueueQuery,
  currentEmployeeId: string,
): Promise<VerificationQueueResult> {
  const from = (filters.page - 1) * filters.pageSize;
  const to = from + filters.pageSize - 1;

  let query = db
    .from('work_entries')
    .select(VERIFICATION_SELECT, { count: 'exact' })
    .eq('status', 'PENDING_VERIFICATION');

  if (filters.siteId) {
    query = query.eq('site_id', filters.siteId);
  }

  if (filters.employeeId) {
    query = query.eq('surveyor_id', filters.employeeId);
  }

  if (filters.from) {
    query = query.gte('work_date', filters.from);
  }

  if (filters.to) {
    query = query.lte('work_date', filters.to);
  }

  const { data, error, count } = await query
    .order('submitted_at', { ascending: true })
    .range(from, to);

  if (error) {
    throw fromSupabaseError(error);
  }

  const rows = (data ?? []).map((value) => {
    const row = asRecord(value);
    const item = mapWorkEntryRow(row);

    const surveyorId = requiredString(row, 'surveyor_id');
    const createdBy = nullableString(row, 'created_by');

    return {
      ...item,
      canVerify:
        surveyorId !== currentEmployeeId &&
        createdBy !== currentEmployeeId,
    };
  });

  return {
    rows,
    total: count ?? 0,
  };
}

export async function getReviewEntryById(
  db: SupabaseClient,
  id: string,
): Promise<ReviewEntry | null> {
  const { data, error } = await db
    .from('work_entries')
    .select(
      'id,entry_no,status,surveyor_id,created_by,surveyor:employees!surveyor_id(name),site:sites!site_id(name)',
    )
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw fromSupabaseError(error);
  }

  if (!data) {
    return null;
  }

  const row = asRecord(data);
  const surveyor = asRelation(row.surveyor);
  const site = asRelation(row.site);

  if (!surveyor || !site) {
    throw AppError.internal();
  }

  return {
    id: requiredString(row, 'id'),
    entryNo: requiredString(row, 'entry_no'),
    status: requiredString(row, 'status') as VerificationStatus,
    surveyorId: requiredString(row, 'surveyor_id'),
    createdBy: nullableString(row, 'created_by'),
    surveyorName: requiredString(surveyor, 'name'),
    siteName: requiredString(site, 'name'),
  };
}

export async function transitionWorkEntry(
  db: SupabaseClient,
  input: {
    workEntryId: string;
    actorId: string;
    action: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT' | 'CANCEL';
    reason: string | null;
  },
): Promise<void> {
  const { error } = await db.rpc('transition_work_entry', {
    p_work_entry_id: input.workEntryId,
    p_actor_id: input.actorId,
    p_action: input.action,
    p_reason: input.reason,
  });

  if (error) {
    throw fromSupabaseError(error);
  }
}
