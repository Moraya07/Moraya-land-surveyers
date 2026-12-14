/** Pure helpers behind the bulk actions on the Salary page. */
import type { SalaryDto, SalaryStatus } from '../api/types';

export type SalaryBulkAction = 'PAID' | 'PENDING' | 'CANCEL';

/** Every status except cancelled: a cancelled record cannot change. */
export const OPEN_STATUSES: SalaryStatus[] = ['PENDING', 'PARTIALLY_PAID', 'PAID'];

/** Which records each action can change. The backend checks the same. */
const ACTION_STATUSES: Record<SalaryBulkAction, SalaryStatus[]> = {
  PAID: ['PENDING', 'PARTIALLY_PAID'],
  PENDING: ['PARTIALLY_PAID', 'PAID'],
  CANCEL: OPEN_STATUSES,
};

/** The most rows the salary list gives in one page. */
export const SALARY_FETCH_SIZE = 100;

export function isOpen(row: Pick<SalaryDto, 'status'>): boolean {
  return OPEN_STATUSES.includes(row.status);
}

export function eligibleFor<T extends Pick<SalaryDto, 'status'>>(
  action: SalaryBulkAction,
  rows: T[],
): T[] {
  return rows.filter((row) => ACTION_STATUSES[action].includes(row.status));
}

/**
 * The money an action touches, in paise: what will be paid, what will stop
 * counting as paid, or the salary amount that will be cancelled.
 */
export function actionAmount(
  action: SalaryBulkAction,
  rows: Pick<SalaryDto, 'amountPaise' | 'paidAmountPaise' | 'pendingPaise'>[],
): number {
  const field = {
    PAID: 'pendingPaise',
    PENDING: 'paidAmountPaise',
    CANCEL: 'amountPaise',
  } as const;

  return rows.reduce((sum, row) => sum + row[field[action]], 0);
}

/**
 * Every record of one employee that can still be paid (pending or partly
 * paid), all pages. Used by "Pay all pending months".
 */
export async function collectPayable(
  fetchPage: (
    status: SalaryStatus,
    page: number,
  ) => Promise<{ data: SalaryDto[]; meta: { total: number } }>,
): Promise<SalaryDto[]> {
  const found = new Map<string, SalaryDto>();

  for (const status of ACTION_STATUSES.PAID) {
    for (const row of await collectOpen(status, fetchPage)) {
      found.set(row.id, row);
    }
  }

  // Oldest month first, the order a person would pay them in.
  return [...found.values()].sort((a, b) =>
    a.periodMonth.localeCompare(b.periodMonth),
  );
}

/**
 * Reads every record that can be changed under the current status filter,
 * page by page. With a CANCELLED filter there is none.
 */
export async function collectOpen(
  statusFilter: string,
  fetchPage: (
    status: SalaryStatus,
    page: number,
  ) => Promise<{ data: SalaryDto[]; meta: { total: number } }>,
): Promise<SalaryDto[]> {
  const found = new Map<string, SalaryDto>();
  const statuses = OPEN_STATUSES.filter(
    (status) => !statusFilter || status === statusFilter,
  );

  for (const status of statuses) {
    for (let page = 1; ; page += 1) {
      const result = await fetchPage(status, page);

      for (const row of result.data) found.set(row.id, row);

      if (result.data.length === 0 || page * SALARY_FETCH_SIZE >= result.meta.total) {
        break;
      }
    }
  }

  return [...found.values()];
}
