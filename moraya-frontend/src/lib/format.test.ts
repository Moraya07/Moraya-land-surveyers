import { describe, expect, it } from 'vitest';

import { formatBillAmount, formatBillDate } from './format';

describe('bill amounts (Excel "General")', () => {
  it('shows plain digits with no separator and no sign', () => {
    expect(formatBillAmount(3_500_000)).toBe('35000');
    expect(formatBillAmount(500_000)).toBe('5000');
    expect(formatBillAmount(0)).toBe('0');
  });

  it('shows paise only when there are some', () => {
    expect(formatBillAmount(3_500_050)).toBe('35000.50');
    expect(formatBillAmount(99)).toBe('0.99');
  });
});

describe('bill dates', () => {
  it('writes day-month-year', () => {
    expect(formatBillDate('2026-09-20')).toBe('20-09-2026');
    expect(formatBillDate('2026-09-07', '/')).toBe('07/09/2026');
  });

  it('leaves other text as it is', () => {
    expect(formatBillDate('')).toBe('');
    expect(formatBillDate('soon')).toBe('soon');
  });
});
