
import { AppError } from './errors';

const ONES = [
  'ZERO',
  'ONE',
  'TWO',
  'THREE',
  'FOUR',
  'FIVE',
  'SIX',
  'SEVEN',
  'EIGHT',
  'NINE',
  'TEN',
  'ELEVEN',
  'TWELVE',
  'THIRTEEN',
  'FOURTEEN',
  'FIFTEEN',
  'SIXTEEN',
  'SEVENTEEN',
  'EIGHTEEN',
  'NINETEEN',
] as const;

const TENS = [
  '',
  '',
  'TWENTY',
  'THIRTY',
  'FORTY',
  'FIFTY',
  'SIXTY',
  'SEVENTY',
  'EIGHTY',
  'NINETY',
] as const;

/**
 * Converts a number from 1 to 999 into words.
 */
function underThousand(value: number): string {
  if (value === 0) {
    return '';
  }

  const words: string[] = [];
  let remaining = value;

  if (remaining >= 100) {
    words.push(ONES[Math.floor(remaining / 100)] ?? '');
    words.push('HUNDRED');
    remaining %= 100;
  }

  if (remaining >= 20) {
    words.push(TENS[Math.floor(remaining / 10)] ?? '');
    const ones = remaining % 10;

    if (ones > 0) {
      words.push(ONES[ones] ?? '');
    }
  } else if (remaining > 0) {
    words.push(ONES[remaining] ?? '');
  }

  return words.filter(Boolean).join(' ');
}

/**
 * Converts integer rupees into the Indian numbering system.
 *
 * Supports CRORE, LAKH, THOUSAND and HUNDRED.
 */
function rupeesToWords(rupees: number): string {
  if (rupees === 0) {
    return 'ZERO';
  }

  const groups: string[] = [];
  let remaining = rupees;

  const crore = Math.floor(remaining / 10_000_000);
  remaining %= 10_000_000;

  const lakh = Math.floor(remaining / 100_000);
  remaining %= 100_000;

  const thousand = Math.floor(remaining / 1_000);
  remaining %= 1_000;

  if (crore > 0) {
    groups.push(`${underThousand(crore)} CRORE`);
  }

  if (lakh > 0) {
    groups.push(`${underThousand(lakh)} LAKH`);
  }

  if (thousand > 0) {
    groups.push(`${underThousand(thousand)} THOUSAND`);
  }

  if (remaining > 0) {
    groups.push(underThousand(remaining));
  }

  return groups.join(' ');
}

/**
 * Converts integer paise into uppercase Indian currency words.
 *
 * Examples:
 * 3500000    -> THIRTY FIVE THOUSAND RUPEES ONLY
 * 10000000   -> ONE LAKH RUPEES ONLY
 * 1234567800 -> ONE CRORE TWENTY THREE LAKH FORTY FIVE
 *               THOUSAND SIX HUNDRED SEVENTY EIGHT RUPEES ONLY
 * 12550      -> ONE HUNDRED TWENTY FIVE RUPEES AND
 *               FIFTY PAISE ONLY
 * 5          -> FIVE PAISE ONLY
 */
export function amountInWords(paise: number): string {
  if (
    !Number.isSafeInteger(paise) ||
    paise < 0
  ) {
    throw AppError.validation({
      amountPaise: [
        'Amount must be a non-negative safe integer in paise.',
      ],
    });
  }

  const rupees = Math.floor(paise / 100);
  const remainingPaise = paise % 100;

  if (rupees === 0 && remainingPaise === 0) {
    return 'ZERO RUPEES ONLY';
  }

  const parts: string[] = [];

  if (rupees > 0) {
    const rupeeWords = rupeesToWords(rupees);
    const rupeeLabel = rupees === 1 ? 'RUPEE' : 'RUPEES';

    parts.push(`${rupeeWords} ${rupeeLabel}`);
  }

  if (remainingPaise > 0) {
    const paiseWords = underThousand(remainingPaise);
    const paiseLabel =
      remainingPaise === 1 ? 'PAISE' : 'PAISE';

    if (rupees > 0) {
      parts.push('AND');
    }

    parts.push(`${paiseWords} ${paiseLabel}`);
  }

  return `${parts.join(' ')} ONLY`;
}
