
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthContext } from '../../types/env';
import { AppError } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import { runBulk, type BulkResult } from '../../lib/bulk';
import {
  getReviewEntryById,
  getWorkEntryDetail,
  listPendingVerificationRows,
  transitionWorkEntry,
  type VerificationQueueResult,
} from './repo';
import type { VerificationQueueQuery } from './schemas';
import {
  cancelVisitIncome,
  deleteCreatedVisitIncome,
  ensureVisitIncome,
  type VisitIncomeResult,
} from '../worker/visitIncome';

type ReviewAction =
  | 'APPROVE'
  | 'REQUEST_CHANGES'
  | 'REJECT'
  | 'CANCEL';

export type BulkApprovalResult = BulkResult;

export async function getVerificationQueue(
  db: SupabaseClient,
  _auth: AuthContext,
  query: VerificationQueueQuery,
): Promise<VerificationQueueResult> {
  return listPendingVerificationRows(db, query);
}

// Does the whole review (checks, visit income, status change, audit) and
// returns nothing. Bulk actions use this directly: they do not need the
// detail, and skipping that read saves 3 database calls per row.
async function applyTransition(
  db: SupabaseClient,
  auth: AuthContext,
  workEntryId: string,
  action: ReviewAction,
  reason: string | null,
): Promise<void> {
  const entry = await getReviewEntryById(db, workEntryId);

  if (!entry || entry.status === 'DRAFT') {
    throw AppError.notFound('Work entry');
  }

  if (action === 'CANCEL') {
    if (
      entry.status !== 'PENDING_VERIFICATION' &&
      entry.status !== 'VERIFIED'
    ) {
      throw AppError.conflict(
        'This work entry cannot be cancelled.',
        'INVALID_STATE',
      );
    }
  } else if (entry.status !== 'PENDING_VERIFICATION') {
    throw AppError.conflict(
      'Only pending work entries can be reviewed.',
      'INVALID_STATE',
    );
  }

  const oldStatus = entry.status;

  // The site's visit rate becomes pending income only when the entry is
  // approved (single, bulk and admin self-approve all come through here).
  // The income is made first and removed again if the approval fails, so a
  // failure never leaves half of the changes behind.
  let visit: VisitIncomeResult | null = null;

  if (action === 'APPROVE') {
    visit = await ensureVisitIncome(db, auth.employeeId, {
      id: workEntryId,
      entryNo: entry.entryNo,
      siteId: entry.siteId,
      workDate: entry.workDate,
    });
  }

  try {
    await transitionWorkEntry(db, {
      workEntryId,
      actorId: auth.employeeId,
      action,
      reason,
    });
  } catch (error) {
    if (visit?.created) {
      await deleteCreatedVisitIncome(db, visit.id).catch(() => undefined);
    }
    throw error;
  }

  // A rejected or cancelled visit (including an approved one that is cancelled
  // later) no longer has a visit rate due. Only a PENDING income is cancelled;
  // received money is left alone.
  if (action === 'REJECT' || action === 'CANCEL') {
    await cancelVisitIncome(
      db,
      workEntryId,
      action === 'REJECT' ? 'Work entry rejected' : 'Work entry cancelled',
    );
  }

  const auditActions: Record<ReviewAction, string> = {
    APPROVE: 'WORK_APPROVED',
    REQUEST_CHANGES: 'WORK_CHANGES_REQUESTED',
    REJECT: 'WORK_REJECTED',
    CANCEL: 'WORK_CANCELLED',
  };

  const newStatuses: Record<ReviewAction, string> = {
    APPROVE: 'VERIFIED',
    REQUEST_CHANGES: 'CHANGES_REQUESTED',
    REJECT: 'REJECTED',
    CANCEL: 'CANCELLED',
  };

  const verbs: Record<ReviewAction, string> = {
    APPROVE: 'approved',
    REQUEST_CHANGES: 'requested changes for',
    REJECT: 'rejected',
    CANCEL: 'cancelled',
  };

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: auditActions[action],
    entityType: 'WORK_ENTRY',
    entityId: workEntryId,
    summary:
      `${auth.name} ${verbs[action]} ${entry.entryNo} ` +
      `(${entry.surveyorName}, ${entry.siteName})`,
    oldValue: {
      status: oldStatus,
    },
    newValue: {
      status: newStatuses[action],
    },
    reason,
  });
}

async function performTransition(
  db: SupabaseClient,
  auth: AuthContext,
  workEntryId: string,
  action: ReviewAction,
  reason: string | null,
) {
  await applyTransition(db, auth, workEntryId, action, reason);

  return getWorkEntryDetail(db, workEntryId);
}

export async function approveWorkEntry(
  db: SupabaseClient,
  auth: AuthContext,
  workEntryId: string,
) {
  return performTransition(
    db,
    auth,
    workEntryId,
    'APPROVE',
    null,
  );
}

export async function requestWorkEntryChanges(
  db: SupabaseClient,
  auth: AuthContext,
  workEntryId: string,
  reason: string,
) {
  return performTransition(
    db,
    auth,
    workEntryId,
    'REQUEST_CHANGES',
    reason,
  );
}

export async function rejectWorkEntry(
  db: SupabaseClient,
  auth: AuthContext,
  workEntryId: string,
  reason: string,
) {
  return performTransition(
    db,
    auth,
    workEntryId,
    'REJECT',
    reason,
  );
}

export async function cancelWorkEntry(
  db: SupabaseClient,
  auth: AuthContext,
  workEntryId: string,
  reason: string,
) {
  return performTransition(
    db,
    auth,
    workEntryId,
    'CANCEL',
    reason,
  );
}

export async function bulkApproveWorkEntries(
  db: SupabaseClient,
  auth: AuthContext,
  ids: string[],
): Promise<BulkApprovalResult> {
  // One row at a time; one failure does not stop the rest.
  return runBulk(ids, (id) =>
    applyTransition(db, auth, id, 'APPROVE', null),
  );
}

export type BulkReviewAction = 'APPROVE' | 'REJECT' | 'REQUEST_CHANGES';

/**
 * Approve, reject or request changes for many entries. Each row goes through
 * the same code as the single action, so the visit income (made on approval,
 * cancelled on reject) and the audit entry (one per row) stay identical.
 * The reason is the same for every row.
 */
export async function bulkReviewWorkEntries(
  db: SupabaseClient,
  auth: AuthContext,
  ids: string[],
  action: BulkReviewAction,
  reason: string | null,
): Promise<BulkApprovalResult> {
  return runBulk(ids, (id) =>
    applyTransition(
      db,
      auth,
      id,
      action,
      action === 'APPROVE' ? null : reason,
    ),
  );
}
