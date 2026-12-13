import { formatInr } from '../lib/money';
import type {
  ReportBank,
  ReportColumn,
  ReportCompany,
  ReportResult,
} from '../reports/core';

/**
 * Display rules shared by the PDF and Excel exports.
 * They mirror the on-screen report (frontend ReportDocument) so that
 * print, PDF and Excel all show the same titles, labels and values.
 */

const REPORT_TITLES: Record<string, string> = {
  'overall-work-site': 'Overall work by site: income + expense',
  'overall-work-site-no-expense': 'Overall work by site',
  'personal-employee-work': 'Employee work report',
  'overall-employee-work': 'Overall employee work',
  'site-invoice': 'Site work statement',
  'overall-site-expense': 'Overall site expenses',
  'individual-site-expense': 'Site expense report',
  'employee-expense': 'Employee expense report',
  'overall-site-income': 'Overall site income',
  'individual-site-income': 'Site income report',
  'individual-employee-salary': 'Employee salary report',
  'overall-salary': 'Overall salary report',
  'employee-salary-expense-summary': 'Employee salary and expense summary',
  'site-net-balance': 'Site net balance',
  'overall-financial-summary': 'Overall financial summary',
};

const COLUMN_LABELS: Record<string, string> = {
  date: 'Date',
  entryNo: 'Entry No.',
  site: 'Site',
  role: 'Role',
  otherPerson: 'Other person',
  time: 'Time',
  expensePaise: 'Expense',
  incomePaise: 'Income',
  remarks: 'Remarks',
  employee: 'Employee',
  employeeCode: 'Employee code',
  designation: 'Designation',
  asSurveyor: 'As surveyor',
  asAssistant: 'As assistant',
  totalEntries: 'Total entries',
  surveyor: 'Surveyor',
  assistant: 'Assistant',
  clientName: 'Client',
  workEntries: 'Work entries',
  visits: 'Visits',
  expenseNo: 'Expense No.',
  workEntryNo: 'Work entry No.',
  category: 'Category',
  expenses: 'Expenses',
  receivedPaise: 'Received',
  pendingIncomePaise: 'Pending income',
  incomeNo: 'Income No.',
  reference: 'Reference',
  invoiceNo: 'Invoice No.',
  status: 'Status',
  amountPaise: 'Amount',
  entries: 'Entries',
  period: 'Period',
  paidAmountPaise: 'Paid amount',
  pendingPaise: 'Pending',
  creditedDate: 'Date',
  months: 'Months',
  salaryAmountPaise: 'Salary amount',
  salaryPaidPaise: 'Salary paid',
  advancePaise: 'Advance',
  payingBalancePaise: 'Paying balance',
  verifiedExpensePaise: 'Verified expenses',
  pendingExpensePaise: 'Pending expenses',
  verifiedIncomePaise: 'Verified income',
  netBalancePaise: 'Net balance',
  line: 'Line',
};

const SUMMARY_LABELS: Record<string, string> = {
  workEntries: 'Work entries',
  visits: 'Visits',
  expensePaise: 'Expenses',
  incomePaise: 'Income',
  expenses: 'Expenses',
  entries: 'Entries',
  amountPaise: 'Amount',
  receivedPaise: 'Received',
  pendingIncomePaise: 'Pending income',
  pendingPaise: 'Pending',
  paidAmountPaise: 'Paid amount',
  months: 'Months',
  salaryAmountPaise: 'Salary amount',
  salaryPaidPaise: 'Salary paid',
  advancePaise: 'Advance',
  payingBalancePaise: 'Paying balance',
  verifiedExpensePaise: 'Verified expenses',
  pendingExpensePaise: 'Pending expenses',
  verifiedIncomePaise: 'Verified income',
  netBalancePaise: 'Net balance',
  siteNetBalancePaise: 'Site net balance',
  afterSalaryBalancePaise: 'Balance after salary',
  salaryPendingPaise: 'Pending salary',
};

const SUBJECT_LABELS: Record<string, string> = {
  employeeName: 'Employee',
  employeeCode: 'Employee code',
  designation: 'Designation',
  siteName: 'Site',
  siteLocation: 'Location',
  clientName: 'Client',
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  PENDING_VERIFICATION: 'Pending approval',
  VERIFIED: 'Verified',
  CHANGES_REQUESTED: 'Changes requested',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
  PENDING: 'Pending',
  RECEIVED: 'Received',
  PARTIALLY_RECEIVED: 'Partly received',
  PAID: 'Paid',
  PARTIALLY_PAID: 'Partly paid',
  ISSUED: 'Issued',
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  REVOKED: 'Revoked',
  COMPLETED: 'Completed',
};

const EN_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export type CellValue = string | number | null;

export function humanise(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\w/, (letter) => letter.toUpperCase());
}

export function reportTitle(result: ReportResult): string {
  return REPORT_TITLES[result.reportKey] ?? result.title;
}

export function columnLabel(column: ReportColumn): string {
  return COLUMN_LABELS[column.key] ?? column.label;
}

export function summaryLabel(key: string): string {
  return SUMMARY_LABELS[key] ?? humanise(key);
}

export function subjectEntries(
  result: ReportResult,
): Array<[string, string]> {
  if (!result.subject) {
    return [];
  }

  const subject = result.subject as Record<string, string | undefined>;

  return Object.keys(SUBJECT_LABELS)
    .map((key): [string, string | undefined] => [
      SUBJECT_LABELS[key] as string,
      subject[key],
    ])
    .filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === 'string' && entry[1].trim().length > 0,
    );
}

/**
 * Filters worth printing. Period is already shown in the sub-heading,
 * and employee/site ids are internal.
 */
export function visibleFilters(
  result: ReportResult,
): Array<[string, string]> {
  const hidden = new Set([
    'period',
    'from',
    'to',
    'label',
    'employeeId',
    'siteId',
  ]);

  return Object.entries(result.filters)
    .filter(
      (entry): entry is [string, string] =>
        !hidden.has(entry[0]) &&
        typeof entry[1] === 'string' &&
        entry[1].trim().length > 0,
    )
    .map(([key, value]): [string, string] => [
      humanise(key),
      value,
    ]);
}

export function isIsoDate(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value)
  );
}

export function formatDateText(value: string): string {
  if (!isIsoDate(value)) {
    return value;
  }

  const [year, month, day] = value.split('-') as [string, string, string];

  return `${day} ${EN_MONTHS[Number(month) - 1] ?? ''} ${year}`;
}

export function statusLabel(value: string): string {
  return STATUS_LABELS[value] ?? value;
}

export function isMoneyKey(key: string): boolean {
  return key.endsWith('Paise');
}

/** Cell text as shown on screen, money without the rupee sign. */
export function formatCellText(
  column: ReportColumn,
  value: CellValue,
  moneyPrefix = '',
): string {
  if (value === null || value === undefined || value === '') {
    return '-';
  }

  if (column.type === 'money') {
    return `${moneyPrefix}${formatInr(Number(value))}`;
  }

  if (column.type === 'number') {
    return Number(value).toLocaleString('en-IN');
  }

  if (column.type === 'date' && typeof value === 'string') {
    return formatDateText(value);
  }

  if (column.type === 'status') {
    return statusLabel(String(value));
  }

  return String(value);
}

export function formatSummaryValue(
  key: string,
  value: number,
  moneyPrefix = '',
): string {
  return isMoneyKey(key)
    ? `${moneyPrefix}${formatInr(value)}`
    : value.toLocaleString('en-IN');
}

/** Totals that are not table columns go in the summary box. */
export function summaryEntries(
  result: ReportResult,
): Array<[string, number]> {
  return Object.entries(result.totals).filter(
    ([key]) => !result.columns.some((column) => column.key === key),
  );
}

export function hasTotalsRow(result: ReportResult): boolean {
  return (
    result.rows.length > 0 &&
    result.columns.some((column) =>
      Object.prototype.hasOwnProperty.call(result.totals, column.key),
    )
  );
}

export function formatGeneratedAt(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );

  const time = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);

  return `${formatDateText(`${parts.year}-${parts.month}-${parts.day}`)}, ${time}`;
}

/**
 * The company e-mail must appear once per document: in the footer, or inside the
 * contact note when the note already has it. These helpers keep it out of the
 * letterhead lines and out of the footer when the note repeats it.
 */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function containsEmail(text: string | null | undefined, email: string | null | undefined): boolean {
  const e = (email ?? '').trim().toLowerCase();
  return e.length > 0 && (text ?? '').toLowerCase().includes(e);
}

/** Removes the e-mail (and an "Email Id-" label in front of it) from a line. */
export function stripEmail(text: string, email: string | null | undefined): string {
  const e = (email ?? '').trim();
  if (!e) return text;
  const pattern = new RegExp(`(?:e-?mail(?:\\s*id)?\\s*[-:\u2013]*\\s*)?${escapeRegExp(e)}`, 'gi');
  return text.replace(pattern, '').replace(/\s{2,}/g, ' ').trim();
}

/** The footer e-mail line, or '' when the contact note already shows the e-mail. */
export function footerEmail(
  note: string | null | undefined,
  email: string | null | undefined,
): string {
  const e = (email ?? '').trim();
  return e && !containsEmail(note, e) ? e : '';
}

export function companyLines(
  company: ReportCompany | null | undefined,
): string[] {
  if (!company) {
    return [];
  }

  const lines: string[] = [];
  const mobiles = company.mobiles.filter((mobile) => mobile.trim());

  if (company.servicesLine.trim()) lines.push(company.servicesLine.trim());
  if (company.address.trim()) lines.push(company.address.trim());
  if (mobiles.length > 0) lines.push(`Mobile :- ${mobiles.join(' - ')}`);
  if (company.pan.trim()) lines.push(`PAN No. : ${company.pan.trim()}`);
  if (company.gstin?.trim()) lines.push(`GSTIN : ${company.gstin.trim()}`);

  // The e-mail belongs in the footer, not in the letterhead.
  return lines.map((line) => stripEmail(line, company.email)).filter((line) => line.length > 0);
}


/**
 * Bank details as plain lines, in the order of the reference sheet
 * (bank name, holder, A/C no. + IFSC, branch, UPI). Empty fields are left out.
 * Used by the report PDF and the report Excel export.
 */
export function bankDetailLines(bank: ReportBank | null | undefined): string[] {
  if (!bank) {
    return [];
  }

  const account = [
    bank.accountNumber.trim() ? `A/C NO. :- ${bank.accountNumber.trim()}` : '',
    bank.ifsc.trim() ? `IFSC CODE :- ${bank.ifsc.trim()}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  return [
    bank.bankName.trim() ? `BANK NAME :- ${bank.bankName.trim()}` : '',
    bank.accountHolder.trim() ? `BANK HOLDER NAME :- ${bank.accountHolder.trim()}` : '',
    account,
    bank.branch.trim() ? `BRANCH :- ${bank.branch.trim()}` : '',
    bank.upiId?.trim() ? `UPI ID :- ${bank.upiId.trim()}` : '',
  ].filter(Boolean);
}
