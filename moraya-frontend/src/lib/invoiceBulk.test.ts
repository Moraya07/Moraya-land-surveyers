import { describe, expect, it } from 'vitest';
import type { InvoiceListItem, InvoiceStatus } from '../api/types';
import {
  availableActions,
  canCancel,
  canIssue,
  canSelect,
  planInvoiceBulk,
  skippedAsFailures,
} from './invoiceBulk';

const row = (id: string, status: InvoiceStatus, paidPaise = 0) =>
  ({ id, status, paidPaise }) as InvoiceListItem;

describe('canIssue, canCancel and canSelect', () => {
  it('issues drafts only', () => {
    expect(canIssue(row('a', 'DRAFT'))).toBe(true);
    for (const status of ['ISSUED', 'PARTIALLY_PAID', 'PAID', 'CANCELLED'] as const) {
      expect(canIssue(row('a', status))).toBe(false);
    }
  });

  it('cancels unpaid drafts and unpaid issued invoices only', () => {
    expect(canCancel(row('a', 'DRAFT'))).toBe(true);
    expect(canCancel(row('a', 'ISSUED'))).toBe(true);
    expect(canCancel(row('a', 'ISSUED', 500))).toBe(false);
    expect(canCancel(row('a', 'PARTIALLY_PAID', 500))).toBe(false);
    expect(canCancel(row('a', 'PAID', 1000))).toBe(false);
    expect(canCancel(row('a', 'CANCELLED'))).toBe(false);
  });

  it('lets a row be ticked only when an action fits it', () => {
    expect(canSelect(row('a', 'DRAFT'))).toBe(true);
    expect(canSelect(row('a', 'ISSUED'))).toBe(true);
    expect(canSelect(row('a', 'PAID', 1000))).toBe(false);
    expect(canSelect(row('a', 'CANCELLED'))).toBe(false);
  });
});

describe('availableActions', () => {
  it('shows only the actions that fit the selected statuses', () => {
    expect(availableActions([row('a', 'DRAFT')])).toEqual({ issue: true, cancel: true });
    expect(availableActions([row('a', 'ISSUED')])).toEqual({ issue: false, cancel: true });
    expect(availableActions([row('a', 'PAID', 10)])).toEqual({ issue: false, cancel: false });
    expect(availableActions([])).toEqual({ issue: false, cancel: false });
  });
});

describe('planInvoiceBulk', () => {
  const selected = [row('c', 'DRAFT'), row('a', 'ISSUED'), row('b', 'DRAFT')];

  it('keeps the selection order and skips rows the action does not fit', () => {
    const issue = planInvoiceBulk(selected, 'issue');
    expect(issue.send.map((r) => r.id)).toEqual(['c', 'b']);
    expect(issue.skipped.map((r) => r.id)).toEqual(['a']);

    const cancel = planInvoiceBulk(selected, 'cancel');
    expect(cancel.send.map((r) => r.id)).toEqual(['c', 'a', 'b']);
    expect(cancel.skipped).toEqual([]);
  });
});

describe('skippedAsFailures', () => {
  it('gives each skipped row the message', () => {
    expect(skippedAsFailures([{ id: 'a' }], 'Not a draft.')).toEqual([
      { id: 'a', code: 'SKIPPED', message: 'Not a draft.' },
    ]);
  });
});
