import { describe, expect, it } from 'vitest';

import {
  currentMonthIST,
  formatPayingBalance,
  isNegativeBalance,
  payingBalance,
} from './payingBalance';

describe('paying balance', () => {
  it('is salary total minus advance total', () => {
    expect(payingBalance(50000, 20000)).toBe(30000);
    expect(payingBalance(40000, 0)).toBe(40000);
    expect(payingBalance(0, 9000)).toBe(-9000);
  });

  it('shows a negative balance with the minus sign before the rupee mark', () => {
    expect(formatPayingBalance(-150000)).toBe('-₹1,500');
    expect(formatPayingBalance(150000)).toBe('₹1,500');
    expect(formatPayingBalance(0)).toBe('₹0');
    expect(isNegativeBalance(-1)).toBe(true);
    expect(isNegativeBalance(0)).toBe(false);
  });

  it('works out the month in Indian time', () => {
    // 31 Dec 20:00 UTC is already 1 Jan in India.
    expect(currentMonthIST(new Date('2026-12-31T20:00:00Z'))).toBe('2027-01');
    expect(currentMonthIST(new Date('2026-12-13T05:00:00Z'))).toBe('2026-12');
  });
});
