import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError, fromSupabaseError } from '../../lib/errors';

export type DashboardRow = Record<string, unknown>;

const WORK_SELECT = `
  id,
  entry_no,
  site_id,
  surveyor_id,
  assistant_id,
  work_date,
  work_time,
  remarks,
  status,
  version,
  review_reason,
  submitted_at,
  verified_at,
  created_at,
  site:sites!site_id (
    id,
    name,
    client_name
  ),
  surveyor:employees!surveyor_id (
    id,
    name,
    employee_code
  ),
  assistant:employees!assistant_id (
    id,
    name,
    employee_code
  ),
  expense:expenses (
    id,
    expense_no,
    amount_paise,
    category,
    categories,
    status
  )
`;

const EXPENSE_SELECT = `
  id,
  expense_no,
  work_entry_id,
  expense_date,
  amount_paise,
  category,
  categories,
  remarks,
  status,
  void_reason,
  verified_at,
  created_at,
  work_entry:work_entries!work_entry_id (
    entry_no
  ),
  employee:employees!employee_id (
    id,
    name,
    employee_code
  ),
  site:sites!site_id (
    id,
    name
  )
`;

const INCOME_SELECT = `
  id,
  income_no,
  site_id,
  income_date,
  amount_paise,
  received_paise,
  reference,
  remarks,
  status,
  invoice_id,
  cancel_reason,
  created_at,
  site:sites!site_id (
    id,
    name,
    client_name
  ),
  invoice:invoices!invoice_id (
    invoice_no
  )
`;

async function fetchRows(
  query: PromiseLike<{
    data: unknown[] | null;
    error: { message: string; code?: string } | null;
  }>,
): Promise<DashboardRow[]> {
  const result = await query;

  if (result.error) {
    throw fromSupabaseError(result.error);
  }

  return (result.data ?? []).map((item) => {
    if (
      typeof item !== 'object' ||
      item === null ||
      Array.isArray(item)
    ) {
      throw AppError.internal();
    }

    return item as DashboardRow;
  });
}

async function fetchCount(
  query: PromiseLike<{
    count: number | null;
    error: { message: string; code?: string } | null;
  }>,
): Promise<number> {
  const result = await query;

  if (result.error) {
    throw fromSupabaseError(result.error);
  }

  return result.count ?? 0;
}

export async function countActiveEmployees(
  db: SupabaseClient,
): Promise<number> {
  return fetchCount(
    db
      .from('employees')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'ACTIVE'),
  );
}

export async function countActiveSites(
  db: SupabaseClient,
): Promise<number> {
  return fetchCount(
    db
      .from('sites')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'ACTIVE'),
  );
}

export async function countPendingVerification(
  db: SupabaseClient,
  date?: string,
): Promise<number> {
  let query = db
    .from('work_entries')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'PENDING_VERIFICATION');

  // Custom dashboard: only the work done on the chosen day.
  if (date) {
    query = query.eq('work_date', date);
  }

  return fetchCount(query);
}

export async function countWorkerWork(
  db: SupabaseClient,
  employeeId: string,
  status?: string,
): Promise<number> {
  let query = db
    .from('work_entries')
    .select('id', { count: 'exact', head: true })
    .eq('surveyor_id', employeeId);

  if (status) {
    query = query.eq('status', status);
  } else {
    query = query.neq('status', 'CANCELLED');
  }

  return fetchCount(query);
}

export async function getRecentWork(
  db: SupabaseClient,
  limit = 5,
  date?: string,
): Promise<DashboardRow[]> {
  let query = db
    .from('work_entries')
    .select(WORK_SELECT)
    .neq('status', 'CANCELLED');

  if (date) {
    query = query.eq('work_date', date);
  }

  return fetchRows(
    query
      .order('created_at', { ascending: false })
      .limit(limit),
  );
}

export async function getRecentWorkerWork(
  db: SupabaseClient,
  employeeId: string,
  limit = 5,
): Promise<DashboardRow[]> {
  return fetchRows(
    db
      .from('work_entries')
      .select(WORK_SELECT)
      .eq('surveyor_id', employeeId)
      .neq('status', 'CANCELLED')
      .order('created_at', { ascending: false })
      .limit(limit),
  );
}

export async function getPendingVerificationWork(
  db: SupabaseClient,
  limit = 5,
  date?: string,
): Promise<DashboardRow[]> {
  let query = db
    .from('work_entries')
    .select(WORK_SELECT)
    .eq('status', 'PENDING_VERIFICATION');

  if (date) {
    query = query.eq('work_date', date);
  }

  return fetchRows(
    query
      .order('submitted_at', { ascending: true })
      .limit(limit),
  );
}

export async function getWorkerChangesRequested(
  db: SupabaseClient,
  employeeId: string,
  limit = 5,
): Promise<DashboardRow[]> {
  return fetchRows(
    db
      .from('work_entries')
      .select(WORK_SELECT)
      .eq('surveyor_id', employeeId)
      .eq('status', 'CHANGES_REQUESTED')
      .order('created_at', { ascending: false })
      .limit(limit),
  );
}

export async function getRecentExpenses(
  db: SupabaseClient,
  limit = 5,
  date?: string,
): Promise<DashboardRow[]> {
  let query = db
    .from('expenses')
    .select(EXPENSE_SELECT)
    .neq('status', 'CANCELLED');

  if (date) {
    query = query.eq('expense_date', date);
  }

  return fetchRows(
    query
      .order('created_at', { ascending: false })
      .limit(limit),
  );
}

export async function getRecentIncome(
  db: SupabaseClient,
  limit = 5,
  date?: string,
): Promise<DashboardRow[]> {
  let query = db
    .from('site_income')
    .select(INCOME_SELECT)
    .neq('status', 'CANCELLED');

  if (date) {
    query = query.eq('income_date', date);
  }

  return fetchRows(
    query
      .order('created_at', { ascending: false })
      .limit(limit),
  );
}

export async function getIncomeForPeriod(
  db: SupabaseClient,
  from: string,
  to: string,
): Promise<DashboardRow[]> {
  return fetchRows(
    db
      .from('site_income')
      .select('received_paise')
      .neq('status', 'CANCELLED')
      .gte('income_date', from)
      .lte('income_date', to)
      .range(0, 4999),
  );
}

export async function getVerifiedExpensesForPeriod(
  db: SupabaseClient,
  from: string,
  to: string,
): Promise<DashboardRow[]> {
  return fetchRows(
    db
      .from('expenses')
      .select('amount_paise')
      .eq('status', 'VERIFIED')
      .gte('expense_date', from)
      .lte('expense_date', to)
      .range(0, 4999),
  );
}

export async function getSalaryPendingRows(
  db: SupabaseClient,
): Promise<DashboardRow[]> {
  return fetchRows(
    db
      .from('salary_records')
      .select(`
        id,
        period_month,
        amount_paise,
        paid_amount_paise,
        employee:employees!employee_id (
          id,
          name
        )
      `)
      .neq('status', 'CANCELLED')
      .order('period_month', { ascending: true })
      .limit(5),
  );
}

export async function getAllSalaryRows(
  db: SupabaseClient,
): Promise<DashboardRow[]> {
  return fetchRows(
    db
      .from('salary_records')
      .select('amount_paise, paid_amount_paise')
      .neq('status', 'CANCELLED')
      .range(0, 4999),
  );
}

export async function getWorkActivityRows(
  db: SupabaseClient,
  from: string,
  to: string,
  status: 'VERIFIED' | 'PENDING_VERIFICATION',
): Promise<DashboardRow[]> {
  return fetchRows(
    db
      .from('work_entries')
      .select('surveyor_id, site_id')
      .eq('status', status)
      .gte('work_date', from)
      .lte('work_date', to)
      .range(0, 4999),
  );
}

export async function getEmployeesByIds(
  db: SupabaseClient,
  ids: string[],
): Promise<DashboardRow[]> {
  if (ids.length === 0) {
    return [];
  }

  return fetchRows(
    db
      .from('employees')
      .select('id, name')
      .in('id', ids),
  );
}

export async function getSitesByIds(
  db: SupabaseClient,
  ids: string[],
): Promise<DashboardRow[]> {
  if (ids.length === 0) {
    return [];
  }

  return fetchRows(
    db
      .from('sites')
      .select('id, name, client_name, status')
      .in('id', ids),
  );
}

export async function getWorkerExpenses(
  db: SupabaseClient,
  employeeId: string,
): Promise<DashboardRow[]> {
  return fetchRows(
    db
      .from('expenses')
      .select('amount_paise, status')
      .eq('employee_id', employeeId)
      .in('status', ['VERIFIED', 'PENDING_VERIFICATION'])
      .range(0, 4999),
  );
}

/** The latest salary month, with all of that month's entries added up. */
export async function getLatestWorkerSalary(
  db: SupabaseClient,
  employeeId: string,
): Promise<DashboardRow | null> {
  const rows = await fetchRows(
    db
      .from('salary_records')
      .select('period_month, amount_paise, status')
      .eq('employee_id', employeeId)
      .neq('status', 'CANCELLED')
      .order('period_month', { ascending: false })
      .limit(100),
  ) as unknown as { period_month: string; amount_paise: number; status: string }[];

  const latest = rows[0];

  if (!latest) {
    return null;
  }

  const month = rows.filter((row) => row.period_month === latest.period_month);
  const all = (status: string) => month.every((row) => row.status === status);

  return {
    period_month: latest.period_month,
    amount_paise: month.reduce((total, row) => total + Number(row.amount_paise), 0),
    status: all('PAID') ? 'PAID' : all('PENDING') ? 'PENDING' : 'PARTIALLY_PAID',
  } as unknown as DashboardRow;
}
