import { formatMoney } from './format';

/** Paying balance = salary total - advance total. It can be negative. */
export function payingBalance(salaryTotalPaise: number, advanceTotalPaise: number): number {
  return salaryTotalPaise - advanceTotalPaise;
}

export function isNegativeBalance(paise: number): boolean {
  return paise < 0;
}

/** "-₹1,500" for a negative balance (sign before the rupee mark), "₹1,500" otherwise. */
export function formatPayingBalance(paise: number): string {
  return paise < 0 ? `-${formatMoney(-paise)}` : formatMoney(paise);
}

/** The month right now in India, as YYYY-MM. */
export function currentMonthIST(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  })
    .format(now)
    .slice(0, 7);
}
