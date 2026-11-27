import { describe, expect, it } from 'vitest';

import { amountInWords } from '../src/lib/words';

describe('amountInWords', () => {
  it.each([
    [3_500_000, 'THIRTY FIVE THOUSAND RUPEES ONLY'],
    [10_000_000, 'ONE LAKH RUPEES ONLY'],
    [
      1_234_567_800,
      'ONE CRORE TWENTY THREE LAKH FORTY FIVE THOUSAND SIX HUNDRED SEVENTY EIGHT RUPEES ONLY',
    ],
    [
      12_550,
      'ONE HUNDRED TWENTY FIVE RUPEES AND FIFTY PAISE ONLY',
    ],
    [5, 'FIVE PAISE ONLY'],
    [0, 'ZERO RUPEES ONLY'],
    [100, 'ONE RUPEE ONLY'],
  ])('converts %i paise to %s', (paise, expected) => {
    expect(amountInWords(paise)).toBe(expected);
  });
});