import { describe, expect, it } from 'vitest';

import {
  financialYear,
  isFutureIST,
  isValidDate,
  monthRange,
  resolvePeriod,
  todayIST,
} from '../src/lib/dates';

const FIXED_NOW = new Date('2026-10-06T20:00:00.000Z');

describe('date helpers', () => {
  describe('financialYear', () => {
    it('resolves the first day of a financial year', () => {
      expect(financialYear('2026-04-01').label).toBe('2026/27');
    });

    it('resolves the last day of a financial year', () => {
      expect(financialYear('2027-03-31').label).toBe('2026/27');
    });

    it('resolves a date before April to the previous financial year', () => {
      expect(financialYear('2026-03-31').label).toBe('2025/26');
    });
  });

  describe('IST date and time', () => {
    it('returns the current date in IST', () => {
      expect(todayIST(FIXED_NOW)).toBe('2026-10-07');
    });

    it('does not treat an earlier time on the current IST date as future', () => {
      expect(
        isFutureIST('2026-10-07', '01:00', FIXED_NOW),
      ).toBe(false);
    });

    it('treats a later time on the current IST date as future', () => {
      expect(
        isFutureIST('2026-10-07', '02:00', FIXED_NOW),
      ).toBe(true);
    });

    it('treats the next IST date as future', () => {
      expect(
        isFutureIST('2026-10-08', '00:00', FIXED_NOW),
      ).toBe(true);
    });
  });

  describe('resolvePeriod', () => {
    it('resolves this week from Monday to Sunday', () => {
      const result = resolvePeriod(
        'this-week',
        undefined,
        undefined,
        FIXED_NOW,
      );

      expect(result.from).toBe('2026-10-05');
      expect(result.to).toBe('2026-10-11');
    });

    it('resolves this month', () => {
      const result = resolvePeriod(
        'this-month',
        undefined,
        undefined,
        FIXED_NOW,
      );

      expect(result.from).toBe('2026-10-01');
      expect(result.to).toBe('2026-10-31');
    });

    it('resolves previous month', () => {
      const result = resolvePeriod(
        'previous-month',
        undefined,
        undefined,
        FIXED_NOW,
      );

      expect(result.from).toBe('2026-09-01');
      expect(result.to).toBe('2026-09-30');
    });

    it('resolves the current financial year', () => {
      const result = resolvePeriod(
        'this-fy',
        undefined,
        undefined,
        FIXED_NOW,
      );

      expect(result.from).toBe('2026-04-01');
      expect(result.to).toBe('2027-03-31');
    });

    it('rejects a custom period without valid date bounds', () => {
      expect(() =>
        resolvePeriod(
          'custom',
          undefined,
          undefined,
          FIXED_NOW,
        ),
      ).toThrow();
    });
  });

  describe('date validation', () => {
    it('rejects an impossible calendar date', () => {
      expect(isValidDate('2026-02-30')).toBe(false);
    });

    it('accepts a valid calendar date', () => {
      expect(isValidDate('2026-02-28')).toBe(true);
    });

    it('returns the correct last day for February 2026', () => {
      expect(monthRange('2026-02')).toEqual({
        from: '2026-02-01',
        to: '2026-02-28',
      });
    });
  });
});