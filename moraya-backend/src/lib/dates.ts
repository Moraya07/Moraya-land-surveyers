
import { z } from 'zod';

import type { Period } from '../types/env';
import { AppError } from './errors';

const IST_OFFSET_MS = 19_800_000;

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Converts a Date into its IST equivalent by adding UTC+5:30.
 */
function toISTDate(now: Date): Date {
  return new Date(now.getTime() + IST_OFFSET_MS);
}

/**
 * Returns today's date in IST.
 */
export function todayIST(now: Date = new Date()): string {
  const date = toISTDate(now);

  return [
    date.getUTCFullYear(),
    pad2(date.getUTCMonth() + 1),
    pad2(date.getUTCDate()),
  ].join('-');
}

/**
 * Returns the current IST date and time.
 */
export function nowIST(
  now: Date = new Date(),
): { date: string; time: string } {
  const date = toISTDate(now);

  return {
    date: [
      date.getUTCFullYear(),
      pad2(date.getUTCMonth() + 1),
      pad2(date.getUTCDate()),
    ].join('-'),
    time: `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`,
  };
}

/**
 * Returns true if the supplied IST date/time is strictly
 * later than the current IST date/time.
 */
export function isFutureIST(
  date: string,
  time: string,
  now: Date = new Date(),
): boolean {
  const current = nowIST(now);

  return `${date}T${time}` > `${current.date}T${current.time}`;
}

/**
 * Checks that a string is a real calendar date in YYYY-MM-DD.
 * Invalid dates such as 2026-02-30 are rejected.
 */
export function isValidDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (
    year < 1 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/**
 * Zod schema for a real YYYY-MM-DD calendar date.
 */
export const dateSchema = z
  .string()
  .refine(isValidDate, {
    message: 'Enter a valid date (YYYY-MM-DD).',
  });

/**
 * Zod schema for a valid 24-hour HH:mm time.
 */
export const timeSchema = z
  .string()
  .regex(
    /^(?:[01]\d|2[0-3]):[0-5]\d$/,
    'Enter a valid time (HH:mm).',
  );

/**
 * Returns the first and last calendar dates of a YYYY-MM month.
 */
export function monthRange(
  yyyyMm: string,
): { from: string; to: string } {
  const match = /^(\d{4})-(\d{2})$/.exec(yyyyMm);

  if (!match) {
    throw AppError.validation({
      periodMonth: ['Enter a valid month (YYYY-MM).'],
    });
  }

  const year = Number(match[1]);
  const month = Number(match[2]);

  if (year < 1 || month < 1 || month > 12) {
    throw AppError.validation({
      periodMonth: ['Enter a valid month (YYYY-MM).'],
    });
  }

  const lastDay = new Date(
    Date.UTC(year, month, 0),
  ).getUTCDate();

  return {
    from: `${match[1]}-${match[2]}-01`,
    to: `${match[1]}-${match[2]}-${pad2(lastDay)}`,
  };
}

/**
 * Returns the Indian financial year containing the supplied date.
 * Financial year starts on 1 April.
 */
export function financialYear(
  date: string,
): {
  startYear: number;
  label: string;
  from: string;
  to: string;
} {
  if (!isValidDate(date)) {
    throw AppError.validation({
      date: ['Enter a valid date (YYYY-MM-DD).'],
    });
  }

  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));

  const startYear = month >= 4 ? year : year - 1;
  const endYear = startYear + 1;

  return {
    startYear,
    label: `${startYear}/${String(endYear % 100).padStart(2, '0')}`,
    from: `${startYear}-04-01`,
    to: `${endYear}-03-31`,
  };
}

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);

  const result = new Date(
    Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + days),
  );

  return [
    result.getUTCFullYear(),
    pad2(result.getUTCMonth() + 1),
    pad2(result.getUTCDate()),
  ].join('-');
}

export function formatDateLabel(date: string): string {
  const [year, month, day] = date.split('-').map(Number);

  if (
    year === undefined ||
    month === undefined ||
    day === undefined
  ) {
    throw AppError.validation({
      date: ['Enter a valid date (YYYY-MM-DD).'],
    });
  }

  return `${pad2(day)} ${MONTH_NAMES[month - 1] ?? ''} ${year}`;
}

/**
 * Resolves the requested reporting period into inclusive date bounds.
 *
 * Supported periods:
 * today, this-week, this-month, previous-month, this-fy,
 * all, custom.
 */
export function resolvePeriod(
  period: Period,
  from?: string,
  to?: string,
  now: Date = new Date(),
): { from: string; to: string; label: string } {
  const today = todayIST(now);

  switch (period) {
    case 'today':
      return {
        from: today,
        to: today,
        label: 'Today',
      };

    case 'this-week': {
      const [year, month, day] = today.split('-').map(Number);

      const current = new Date(
        Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1),
      );

      // Sunday = 0; Monday = 0 ... Sunday = 6.
      const daysSinceMonday =
        (current.getUTCDay() + 6) % 7;

      const weekStart = addDays(today, -daysSinceMonday);
      const weekEnd = addDays(weekStart, 6);

      return {
        from: weekStart,
        to: weekEnd,
        label: 'This Week',
      };
    }

    case 'this-month': {
      const range = monthRange(today.slice(0, 7));

      return {
        ...range,
        label: 'This Month',
      };
    }

    case 'previous-month': {
      const [year, month] = today.split('-').map(Number);

      const firstOfCurrentMonth =
        `${year}-${pad2(month ?? 1)}-01`;

      const previousMonthLastDay = addDays(
        firstOfCurrentMonth,
        -1,
      );

      const range = monthRange(
        previousMonthLastDay.slice(0, 7),
      );

      return {
        ...range,
        label: 'Previous Month',
      };
    }

    case 'this-fy': {
      const fy = financialYear(today);

      return {
        from: fy.from,
        to: fy.to,
        label: `FY ${fy.label}`,
      };
    }

    case 'all':
      return {
        from: '2000-01-01',
        to: today,
        label: 'All Time',
      };

    case 'custom': {
      if (
        !from ||
        !to ||
        !isValidDate(from) ||
        !isValidDate(to) ||
        from > to
      ) {
        throw AppError.validation({
          from: ['Enter a valid custom date range.'],
          to: ['End date must be on or after the start date.'],
        });
      }

      return {
        from,
        to,
        label: `${formatDateLabel(from)} to ${formatDateLabel(to)}`,
      };
    }

    default:
      throw AppError.validation({
        period: ['Select a valid reporting period.'],
      });
  }
}
