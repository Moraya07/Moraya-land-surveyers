import { describe, expect, it } from 'vitest';

import {
  assertPaise,
  formatInr,
  mulQtyRate,
} from '../src/lib/money';

describe('money helpers', () => {
  describe('formatInr', () => {
    it.each([
      [12_500_000, '1,25,000'],
      [84_500_000, '8,45,000'],
      [12_550, '125.50'],
      [99, '0.99'],
      [0, '0'],
      [-125_000, '-1,250'],
    ])('formats %i paise as %s', (paise, expected) => {
      expect(formatInr(paise)).toBe(expected);
    });
  });

  describe('mulQtyRate', () => {
    it('multiplies a whole quantity by a rate', () => {
      expect(mulQtyRate(7, 500_000)).toBe(3_500_000);
    });

    it('rounds fractional quantities to the nearest paise', () => {
      expect(mulQtyRate(2.5, 33_333)).toBe(83_333);
    });
  });

  describe('assertPaise', () => {
    it('accepts a non-negative safe integer', () => {
      expect(assertPaise(12_500)).toBe(12_500);
    });

    it.each([1.5, Number.NaN, -1])(
      'rejects invalid paise value %s',
      (value) => {
        expect(() => assertPaise(value)).toThrow();
      },
    );
  });
});