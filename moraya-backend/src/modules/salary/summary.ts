// U7: the Total / Paid / Pending cards on the Salary page show two sets of
// numbers: Overall (all months) and Monthly (one month). Both are worked out
// here from the same rows, so Pending is always Total - Paid for both.
//
// Advance is never part of these figures. Cancelled records are never read.

export interface SalaryFigures {
  totalPaise: number;
  paidPaise: number;
  pendingPaise: number;
}

export interface SalarySummary {
  /** Every month. Employee, status and search filters apply; month filters do not. */
  overall: SalaryFigures;
  /** One month (YYYY-MM). Same filters, plus that month. */
  month: SalaryFigures & { month: string };
}

export interface SummaryRow {
  period_month: string;
  amount_paise: number;
  paid_amount_paise: number;
}

interface MonthFilters {
  periodMonth?: string;
  fromMonth?: string;
  toMonth?: string;
}

const empty = (): SalaryFigures => ({ totalPaise: 0, paidPaise: 0, pendingPaise: 0 });

function add(figures: SalaryFigures, row: SummaryRow): void {
  figures.totalPaise += Number(row.amount_paise);
  figures.paidPaise += Number(row.paid_amount_paise);
  figures.pendingPaise = figures.totalPaise - figures.paidPaise;
}

/**
 * Which month the "Monthly" number is about:
 * the chosen month; else the last month of the From/To range;
 * else the latest month that has a record; else the current month.
 */
export function pickSummaryMonth(
  filters: MonthFilters,
  rows: Pick<SummaryRow, 'period_month'>[],
  currentMonth: string,
): string {
  if (filters.periodMonth) return filters.periodMonth;
  if (filters.toMonth) return filters.toMonth;

  let latest: string | null = null;
  for (const row of rows) {
    if (filters.fromMonth && row.period_month < filters.fromMonth) continue;
    if (latest === null || row.period_month > latest) latest = row.period_month;
  }

  return latest ?? currentMonth;
}

export function buildSalarySummary(
  rows: SummaryRow[],
  filters: MonthFilters,
  currentMonth: string,
): SalarySummary {
  const month = pickSummaryMonth(filters, rows, currentMonth);
  const overall = empty();
  const monthly = empty();

  for (const row of rows) {
    add(overall, row);
    if (row.period_month === month) add(monthly, row);
  }

  return { overall, month: { month, ...monthly } };
}
