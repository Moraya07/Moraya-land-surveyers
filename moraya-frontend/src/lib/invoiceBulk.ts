/** Pure helpers behind bulk Issue and bulk Cancel on the Invoices page. */
import type { InvoiceListItem } from '../api/types';
import type { BulkFailure } from './bulk';

type Row = Pick<InvoiceListItem, 'id' | 'status' | 'paidPaise'>;

/** Only a draft can be issued. */
export function canIssue(row: Pick<InvoiceListItem, 'status'>): boolean {
  return row.status === 'DRAFT';
}

/** A draft or an issued invoice with nothing paid. Payments are cancelled first. */
export function canCancel(row: Pick<InvoiceListItem, 'status' | 'paidPaise'>): boolean {
  return (
    (row.status === 'DRAFT' || row.status === 'ISSUED') && row.paidPaise === 0
  );
}

/** A row can be ticked when at least one bulk action fits it. */
export function canSelect(row: Row): boolean {
  return canIssue(row) || canCancel(row);
}

export type InvoiceBulkAction = 'issue' | 'cancel';

export interface InvoiceBulkPlan<T extends Row> {
  /** Rows the action will be sent for, in the order they were selected. */
  send: T[];
  /** Selected rows the action does not fit. They are not sent. */
  skipped: T[];
}

/**
 * Splits the selected rows for one action. The order of `selected` is kept:
 * invoices are numbered in the order they are sent.
 */
export function planInvoiceBulk<T extends Row>(
  selected: readonly T[],
  action: InvoiceBulkAction,
): InvoiceBulkPlan<T> {
  const fits = action === 'issue' ? canIssue : canCancel;

  return {
    send: selected.filter((row) => fits(row)),
    skipped: selected.filter((row) => !fits(row)),
  };
}

/** Which actions to show for the selected rows. */
export function availableActions(
  selected: readonly Row[],
): { issue: boolean; cancel: boolean } {
  return {
    issue: selected.some(canIssue),
    cancel: selected.some(canCancel),
  };
}

/** Turns skipped rows into failure rows, so the result dialog names them. */
export function skippedAsFailures(
  skipped: readonly Pick<Row, 'id'>[],
  message: string,
): BulkFailure[] {
  return skipped.map((row) => ({ id: row.id, code: 'SKIPPED', message }));
}
