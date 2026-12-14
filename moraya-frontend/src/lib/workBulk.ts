import type { WorkEntryListItem } from '../api/types';

/** Only entries waiting for review can be approved, rejected or sent back. */
export function isReviewable(row: Pick<WorkEntryListItem, 'status'>): boolean {
  return row.status === 'PENDING_VERIFICATION';
}
