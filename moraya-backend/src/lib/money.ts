
import { z } from 'zod';

import { AppError } from './errors';

/**
 * Formats integer paise using Indian digit grouping.
 *
 * Examples:
 * 12500000 -> "1,25,000"
 * 84500000 -> "8,45,000"
 * 12550    -> "125.50"
 * 99       -> "0.99"
 * 0        -> "0"
 */
export function formatInr(paise: number): string {
  if (!Number.isSafeInteger(paise)) {
    throw AppError.validation({
      amountPaise: ['Amount must be a safe integer.'],
    });
  }

  const negative = paise < 0;
  const absolute = Math.abs(paise);

  const rupees = Math.floor(absolute / 100);
  const remainder = absolute % 100;

  const grouped = groupIndianNumber(rupees);

  const formatted =
    remainder === 0
      ? grouped
      : `${grouped}.${String(remainder).padStart(2, '0')}`;

  return negative ? `-${formatted}` : formatted;
}

/**
 * Formats paise using Indian grouping and adds the rupee symbol.
 */
export function formatInrSymbol(paise: number): string {
  return `₹${formatInr(paise)}`;
}

/**
 * Groups an integer using Indian numbering:
 * last three digits, then groups of two.
 */
function groupIndianNumber(value: number): string {
  const digits = String(value);

  if (digits.length <= 3) {
    return digits;
  }

  const lastThree = digits.slice(-3);
  const remaining = digits.slice(0, -3);

  const groups: string[] = [];

  for (let end = remaining.length; end > 0; end -= 2) {
    const start = Math.max(0, end - 2);
    groups.unshift(remaining.slice(start, end));
  }

  return `${groups.join(',')},${lastThree}`;
}

/**
 * Validates non-negative integer paise.
 */
export function assertPaise(n: unknown): number {
  if (
    typeof n !== 'number' ||
    !Number.isSafeInteger(n) ||
    n < 0
  ) {
    throw AppError.validation({
      amountPaise: [
        'Amount must be a non-negative safe integer in paise.',
      ],
    });
  }

  return n;
}

/**
 * Positive paise schema.
 * Maximum: 10,000,000,000 paise.
 */
export const paiseSchema = z
  .number()
  .int()
  .positive()
  .max(10_000_000_000);

/**
 * Non-negative paise schema.
 */
export const paiseNonNegSchema = z
  .number()
  .int()
  .nonnegative()
  .max(10_000_000_000);

/**
 * Multiplies a quantity by a rate in paise.
 *
 * Quantity is rounded to hundredths first.
 * Final amount is rounded to the nearest paise.
 *
 * Examples:
 * (7, 500000) -> 3500000
 * (2.5, 33333) -> 83333
 */
export function mulQtyRate(
  quantity: number,
  ratePaise: number,
): number {
  if (
    !Number.isFinite(quantity) ||
    quantity < 0 ||
    !Number.isSafeInteger(ratePaise) ||
    ratePaise < 0
  ) {
    throw AppError.validation({
      amountPaise: ['Quantity and rate must be valid non-negative numbers.'],
    });
  }

  // toPrecision(12) strips binary float noise (e.g. 1.005 * 100 = 100.49999999999999)
  const hundredths = Math.round(Number((quantity * 100).toPrecision(12)));

  if (!Number.isSafeInteger(hundredths)) {
    throw AppError.validation({
      quantity: ['Quantity is too large.'],
    });
  }

  const amount = Math.round(
    (hundredths * ratePaise) / 100,
  );

  if (!Number.isSafeInteger(amount)) {
    throw AppError.validation({
      amountPaise: ['Calculated amount is too large.'],
    });
  }

  return amount;
}

/**
 * Adds integer paise values safely.
 */
export function sumPaise(values: number[]): number {
  let total = 0;

  for (const value of values) {
    if (!Number.isSafeInteger(value)) {
      throw AppError.validation({
        amountPaise: ['All amounts must be safe integers.'],
      });
    }

    total += value;

    if (!Number.isSafeInteger(total)) {
      throw AppError.validation({
        amountPaise: ['Total amount is too large.'],
      });
    }
  }

  return total;
}

/**
 * Amount as the bill sheet (INVOICE_MS_25.xlsx) shows it: plain digits, no
 * thousands separator, no currency sign (Excel "General").
 *
 * Examples: 3500000 -> "35000", 3500050 -> "35000.50", 0 -> "0".
 */
export function formatBillAmount(paise: number): string {
  if (!Number.isSafeInteger(paise)) {
    throw AppError.validation({
      amountPaise: ['Amount must be a safe integer.'],
    });
  }

  const negative = paise < 0;
  const absolute = Math.abs(paise);
  const rupees = Math.floor(absolute / 100);
  const remainder = absolute % 100;
  const text =
    remainder === 0
      ? String(rupees)
      : `${rupees}.${String(remainder).padStart(2, '0')}`;

  return negative ? `-${text}` : text;
}
