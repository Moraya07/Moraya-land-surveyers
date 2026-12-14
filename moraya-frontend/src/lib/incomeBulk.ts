/** Pure helpers behind bulk "Mark received" on the Income page. */
import type { IncomeListItem, IncomeStatus } from '../api/types';

const RECEIVABLE_STATUSES: IncomeStatus[] = ['PENDING', 'PARTIALLY_RECEIVED'];

/** The most rows the income list gives in one page. */
export const INCOME_FETCH_SIZE = 100;

/** Invoice payments are changed from the invoice, so they are left out. */
export function canReceive(
  row: Pick<IncomeListItem, 'status' | 'invoiceId'>,
): boolean {
  return !row.invoiceId && RECEIVABLE_STATUSES.includes(row.status);
}

/** What is still to be received on these records, in paise. */
export function totalToReceive(
  rows: Pick<IncomeListItem, 'amountPaise' | 'receivedPaise'>[],
): number {
  return rows.reduce((sum, row) => sum + row.amountPaise - row.receivedPaise, 0);
}

/**
 * Reads every record that can be marked received under the current status
 * filter, page by page. With a Received or Cancelled filter there is none.
 */
export async function collectReceivable(
  statusFilter: string,
  fetchPage: (
    status: IncomeStatus,
    page: number,
  ) => Promise<{ data: IncomeListItem[]; meta: { total: number } }>,
): Promise<IncomeListItem[]> {
  const found = new Map<string, IncomeListItem>();
  const statuses = RECEIVABLE_STATUSES.filter(
    (status) => !statusFilter || status === statusFilter,
  );

  for (const status of statuses) {
    for (let page = 1; ; page += 1) {
      const result = await fetchPage(status, page);

      for (const row of result.data) {
        if (canReceive(row)) found.set(row.id, row);
      }

      if (result.data.length === 0 || page * INCOME_FETCH_SIZE >= result.meta.total) {
        break;
      }
    }
  }

  return [...found.values()];
}
