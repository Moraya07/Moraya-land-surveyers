const EN_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const MR_MONTHS = [
  'जाने', 'फेब्रु', 'मार्च', 'एप्रिल', 'मे', 'जून',
  'जुलै', 'ऑग', 'सप्टें', 'ऑक्टो', 'नोव्हें', 'डिसें',
];

function getLanguage(): 'en' | 'mr' {
  try {
    return window.localStorage.getItem('moraya.lang') === 'mr' ? 'mr' : 'en';
  } catch {
    return 'en';
  }
}

function groupIndianDigits(digits: string): string {
  if (digits.length <= 3) return digits;
  const lastThree = digits.slice(-3);
  const leading = digits.slice(0, -3);
  return `${leading.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${lastThree}`;
}

export function formatInr(paise: number): string {
  if (!Number.isSafeInteger(paise)) return '—';

  const negative = paise < 0;
  const absolute = Math.abs(paise);
  const rupees = Math.floor(absolute / 100);
  const cents = absolute % 100;
  const grouped = groupIndianDigits(String(rupees));
  const formatted = cents === 0
    ? grouped
    : `${grouped}.${String(cents).padStart(2, '0')}`;

  return negative ? `-${formatted}` : formatted;
}

/**
 * Amount as the bill sheet shows it: plain digits, no thousands separator,
 * no currency sign (Excel "General"). 3500000 -> "35000", 3500050 -> "35000.50".
 */
export function formatBillAmount(paise: number): string {
  if (!Number.isSafeInteger(paise)) return '';

  const negative = paise < 0;
  const absolute = Math.abs(paise);
  const rupees = Math.floor(absolute / 100);
  const cents = absolute % 100;
  const text = cents === 0 ? String(rupees) : `${rupees}.${String(cents).padStart(2, '0')}`;

  return negative ? `-${text}` : text;
}

/** "2026-09-20" -> "20-09-2026" (separator is "-" or "/"). Other text is returned as it is. */
export function formatBillDate(value: string, separator: '-' | '/' = '-'): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);

  return match ? [match[3], match[2], match[1]].join(separator) : value;
}

export function formatMoney(paise: number): string {
  return `₹${formatInr(paise)}`;
}

export function parseRupeesToPaise(text: string): number | null {
  const normalized = text.trim().replace(/^[₹■]\s*/, '').replace(/[,\s]/g, '');
  if (!normalized) return null;
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(normalized)) return null;

  const negative = normalized.startsWith('-');
  const unsigned = negative ? normalized.slice(1) : normalized;
  const [rupeesText, fractionText = ''] = unsigned.split('.');
  const rupees = BigInt(rupeesText);
  const paise = BigInt((fractionText + '00').slice(0, 2));
  const total = rupees * 100n + paise;
  const signed = negative ? -total : total;

  if (signed > BigInt(Number.MAX_SAFE_INTEGER) ||
      signed < BigInt(Number.MIN_SAFE_INTEGER)) return null;

  return Number(signed);
}

export function paiseToRupeesText(paise: number | null): string {
  if (paise === null || !Number.isSafeInteger(paise)) return '';
  const negative = paise < 0;
  const absolute = Math.abs(paise);
  const rupees = Math.floor(absolute / 100);
  const cents = absolute % 100;
  return `${negative ? '-' : ''}${rupees}${cents === 0 ? '' : `.${String(cents).padStart(2, '0')}`}`;
}

function parseDateParts(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) return null;

  return { year, month, day };
}

function monthLabel(month: number): string {
  const months = getLanguage() === 'mr' ? MR_MONTHS : EN_MONTHS;
  return months[month - 1] ?? '';
}

export function formatDate(value: string): string {
  const parts = parseDateParts(value);
  if (!parts) return '—';
  return `${String(parts.day).padStart(2, '0')} ${monthLabel(parts.month)} ${parts.year}`;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';

  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const values = Object.fromEntries(dateParts.map((part) => [part.type, part.value]));
  const dateLabel = formatDate(`${values.year}-${values.month}-${values.day}`);
  const timeLabel = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);

  return `${dateLabel}, ${timeLabel}`;
}

export function formatTime(value: string): string {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return '—';
  const hour = Number(match[1]);
  const minute = match[2];
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${minute} ${suffix}`;
}

export function formatMonth(value: string): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value);
  if (!match) return '—';
  return `${monthLabel(Number(match[2]))} ${match[1]}`;
}

function getIstDateParts(date: Date): { year: string; month: string; day: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    year: values.year ?? '1970',
    month: values.month ?? '01',
    day: values.day ?? '01',
  };
}

export function todayISO(): string {
  const parts = getIstDateParts(new Date());
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function currentMonth(): string {
  return todayISO().slice(0, 7);
}

export function firstDayOfMonth(): string {
  return `${currentMonth()}-01`;
}

export function shiftDays(value: string, amount: number): string {
  const parts = parseDateParts(value);
  if (!parts || !Number.isInteger(amount)) return '';
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + amount));
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return Array.from(words[0]).slice(0, 2).join('').toUpperCase();
  return `${Array.from(words[0])[0] ?? ''}${Array.from(words[words.length - 1])[0] ?? ''}`.toUpperCase();
}
