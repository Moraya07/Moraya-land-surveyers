import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AuthContext,
  IncomeStatus,
  Period,
  SalaryStatus,
  VerificationStatus,
} from '../../types/env';
import { hasPermission } from '../../middleware/rbac';
import { formatDateLabel, resolvePeriod } from '../../lib/dates';
import { categoriesFromRow } from '../../lib/categories';

import {
  countActiveEmployees,
  countActiveSites,
  countPendingVerification,
  countWorkerWork,
  getRecentWork,
  getRecentWorkerWork,
  getPendingVerificationWork,
  getWorkerChangesRequested,
  getRecentExpenses,
  getRecentIncome,
  getIncomeForPeriod,
  getVerifiedExpensesForPeriod,
  getSalaryPendingRows,
  getAllSalaryRows,
  getWorkActivityRows,
  getEmployeesByIds,
  getSitesByIds,
  getWorkerExpenses,
  getLatestWorkerSalary,
  type DashboardRow,
} from './repo';

type WorkEntryListItem = {
  id: string;
  entryNo: string;
  workDate: string;
  workTime: string;
  status: VerificationStatus;
  site: {
    id: string;
    name: string;
    clientName: string;
  };
  surveyor: {
    id: string;
    name: string;
    employeeCode: string;
  };
  assistant: {
    id: string;
    name: string;
    employeeCode: string;
  } | null;
  expense: {
    id: string;
    expenseNo: string;
    amountPaise: number;
    category: string;
    categories: string[];
    status: VerificationStatus;
  } | null;
  remarks: string | null;
  version: number;
  reviewReason: string | null;
  submittedAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
};

type ExpenseListItem = {
  id: string;
  expenseNo: string;
  workEntryId: string;
  workEntryNo: string;
  expenseDate: string;
  amountPaise: number;
  category: string;
  categories: string[];
  remarks: string | null;
  status: VerificationStatus;
  voidReason: string | null;
  employee: {
    id: string;
    name: string;
    employeeCode: string;
  };
  site: {
    id: string;
    name: string;
  };
  verifiedAt: string | null;
  createdAt: string;
};

type IncomeListItem = {
  id: string;
  incomeNo: string;
  siteId: string;
  siteName: string;
  clientName: string;
  incomeDate: string;
  amountPaise: number;
  receivedPaise: number;
  reference: string | null;
  remarks: string | null;
  status: IncomeStatus;
  invoiceId: string | null;
  invoiceNo: string | null;
  cancelReason: string | null;
  createdAt: string;
};

function asRecord(value: unknown): DashboardRow | null {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value)
  ) {
    return null;
  }

  return value as DashboardRow;
}

function asRelation(value: unknown): DashboardRow | null {
  if (Array.isArray(value)) {
    return asRecord(value[0]);
  }

  return asRecord(value);
}

function stringValue(
  row: DashboardRow,
  key: string,
  fallback = '',
): string {
  const value = row[key];
  return typeof value === 'string' ? value : fallback;
}

function nullableString(
  row: DashboardRow,
  key: string,
): string | null {
  const value = row[key];
  return typeof value === 'string' ? value : null;
}

function numberValue(row: DashboardRow, key: string): number {
  const value = row[key];

  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}

function sumColumn(rows: DashboardRow[], key: string): number {
  return rows.reduce(
    (total, row) => total + numberValue(row, key),
    0,
  );
}

function mapWorkEntry(row: DashboardRow): WorkEntryListItem {
  const site = asRelation(row.site);
  const surveyor = asRelation(row.surveyor);
  const assistant = asRelation(row.assistant);
  const expense = asRelation(row.expense);

  return {
    id: stringValue(row, 'id'),
    entryNo: stringValue(row, 'entry_no'),
    workDate: stringValue(row, 'work_date'),
    workTime: stringValue(row, 'work_time'),
    status: stringValue(
      row,
      'status',
      'PENDING_VERIFICATION',
    ) as VerificationStatus,
    site: {
      id: site ? stringValue(site, 'id') : stringValue(row, 'site_id'),
      name: site ? stringValue(site, 'name') : '',
      clientName: site ? stringValue(site, 'client_name') : '',
    },
    surveyor: {
      id: surveyor
        ? stringValue(surveyor, 'id')
        : stringValue(row, 'surveyor_id'),
      name: surveyor ? stringValue(surveyor, 'name') : '',
      employeeCode: surveyor
        ? stringValue(surveyor, 'employee_code')
        : '',
    },
    assistant: assistant
      ? {
          id: stringValue(assistant, 'id'),
          name: stringValue(assistant, 'name'),
          employeeCode: stringValue(assistant, 'employee_code'),
        }
      : null,
    expense: expense
      ? {
          id: stringValue(expense, 'id'),
          expenseNo: stringValue(expense, 'expense_no'),
          amountPaise: numberValue(expense, 'amount_paise'),
          category: categoriesFromRow(expense)[0] ?? 'OTHER',
          categories: categoriesFromRow(expense),
          status: stringValue(
            expense,
            'status',
            'PENDING_VERIFICATION',
          ) as VerificationStatus,
        }
      : null,
    remarks: nullableString(row, 'remarks'),
    version: numberValue(row, 'version'),
    reviewReason: nullableString(row, 'review_reason'),
    submittedAt: nullableString(row, 'submitted_at'),
    verifiedAt: nullableString(row, 'verified_at'),
    createdAt: stringValue(row, 'created_at'),
  };
}

function mapExpense(row: DashboardRow): ExpenseListItem {
  const workEntry = asRelation(row.work_entry);
  const employee = asRelation(row.employee);
  const site = asRelation(row.site);

  return {
    id: stringValue(row, 'id'),
    expenseNo: stringValue(row, 'expense_no'),
    workEntryId: stringValue(row, 'work_entry_id'),
    workEntryNo: workEntry
      ? stringValue(workEntry, 'entry_no')
      : '',
    expenseDate: stringValue(row, 'expense_date'),
    amountPaise: numberValue(row, 'amount_paise'),
    category: categoriesFromRow(row)[0] ?? 'OTHER',
    categories: categoriesFromRow(row),
    remarks: nullableString(row, 'remarks'),
    status: stringValue(
      row,
      'status',
      'PENDING_VERIFICATION',
    ) as VerificationStatus,
    voidReason: nullableString(row, 'void_reason'),
    employee: {
      id: employee ? stringValue(employee, 'id') : '',
      name: employee ? stringValue(employee, 'name') : '',
      employeeCode: employee
        ? stringValue(employee, 'employee_code')
        : '',
    },
    site: {
      id: site ? stringValue(site, 'id') : stringValue(row, 'site_id'),
      name: site ? stringValue(site, 'name') : '',
    },
    verifiedAt: nullableString(row, 'verified_at'),
    createdAt: stringValue(row, 'created_at'),
  };
}

function mapIncome(row: DashboardRow): IncomeListItem {
  const site = asRelation(row.site);
  const invoice = asRelation(row.invoice);

  return {
    id: stringValue(row, 'id'),
    incomeNo: stringValue(row, 'income_no'),
    siteId: site
      ? stringValue(site, 'id')
      : stringValue(row, 'site_id'),
    siteName: site ? stringValue(site, 'name') : '',
    clientName: site ? stringValue(site, 'client_name') : '',
    incomeDate: stringValue(row, 'income_date'),
    amountPaise: numberValue(row, 'amount_paise'),
    receivedPaise: numberValue(row, 'received_paise'),
    reference: nullableString(row, 'reference'),
    remarks: nullableString(row, 'remarks'),
    status: stringValue(row, 'status', 'PENDING') as IncomeStatus,
    invoiceId: nullableString(row, 'invoice_id'),
    invoiceNo: invoice
      ? nullableString(invoice, 'invoice_no')
      : null,
    cancelReason: nullableString(row, 'cancel_reason'),
    createdAt: stringValue(row, 'created_at'),
  };
}

function uniqueIds(rows: DashboardRow[], key: string): string[] {
  const ids = new Set<string>();

  for (const row of rows) {
    const value = row[key];

    if (typeof value === 'string' && value.length > 0) {
      ids.add(value);
    }
  }

  return [...ids];
}

type ActivityCounts = {
  verified: number;
  pending: number;
};

function buildActivity(
  verifiedRows: DashboardRow[],
  pendingRows: DashboardRow[],
  employees: DashboardRow[],
): Array<{
  employeeId: string;
  name: string;
  verifiedWorkEntries: number;
  pendingWorkEntries: number;
}> {
  const counts = new Map<string, ActivityCounts>();

  for (const row of verifiedRows) {
    const id = stringValue(row, 'surveyor_id');
    if (!id) continue;

    const current = counts.get(id) ?? {
      verified: 0,
      pending: 0,
    };

    current.verified += 1;
    counts.set(id, current);
  }

  for (const row of pendingRows) {
    const id = stringValue(row, 'surveyor_id');
    if (!id) continue;

    const current = counts.get(id) ?? {
      verified: 0,
      pending: 0,
    };

    current.pending += 1;
    counts.set(id, current);
  }

  const employeeNames = new Map<string, string>();

  for (const employee of employees) {
    employeeNames.set(
      stringValue(employee, 'id'),
      stringValue(employee, 'name'),
    );
  }

  return [...counts.entries()]
    .filter(([id]) => employeeNames.has(id))
    .map(([employeeId, activity]) => ({
      employeeId,
      name: employeeNames.get(employeeId) ?? '',
      verifiedWorkEntries: activity.verified,
      pendingWorkEntries: activity.pending,
    }))
    .sort(
      (a, b) =>
        b.verifiedWorkEntries - a.verifiedWorkEntries ||
        b.pendingWorkEntries - a.pendingWorkEntries,
    )
    .slice(0, 5);
}

function buildActiveSites(
  verifiedRows: DashboardRow[],
  sites: DashboardRow[],
): Array<{
  id: string;
  name: string;
  clientName: string;
  verifiedWorkEntries: number;
}> {
  const counts = new Map<string, number>();

  for (const row of verifiedRows) {
    const id = stringValue(row, 'site_id');
    if (!id) continue;

    counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  const siteById = new Map<string, DashboardRow>();

  for (const site of sites) {
    if (stringValue(site, 'status') !== 'ACTIVE') {
      continue;
    }

    siteById.set(stringValue(site, 'id'), site);
  }

  return [...counts.entries()]
    .filter(([id]) => siteById.has(id))
    .map(([id, verifiedWorkEntries]) => {
      const site = siteById.get(id);

      return {
        id,
        name: site ? stringValue(site, 'name') : '',
        clientName: site
          ? stringValue(site, 'client_name')
          : '',
        verifiedWorkEntries,
      };
    })
    .sort(
      (a, b) =>
        b.verifiedWorkEntries - a.verifiedWorkEntries,
    )
    .slice(0, 5);
}

export async function getAdminDashboard(
  db: SupabaseClient,
  auth: AuthContext,
  requestedPeriod: Period,
  customDate?: string,
) {
  // Custom = one calendar day picked by the admin. The same day is used
  // for the totals and for the lists below, so the whole dashboard shows
  // that day only.
  const isCustom = requestedPeriod === 'custom';
  const day = isCustom ? customDate : undefined;

  const period = isCustom
    ? {
        ...resolvePeriod('custom', customDate, customDate),
        label: formatDateLabel(customDate ?? ''),
      }
    : resolvePeriod(requestedPeriod);

  const canViewWork =
    hasPermission(auth, 'work_expense_view') ||
    hasPermission(auth, 'verification');
  const canViewVerification = hasPermission(auth, 'verification');
  const canViewIncome = hasPermission(auth, 'income_management');
  const canViewSalary = hasPermission(auth, 'salary_management');

  const [
    activeEmployees,
    activeSitesCount,
    pendingVerificationCount,
    incomeRows,
    expenseRows,
    salaryRows,
    recentWorkRows,
    recentExpenseRows,
    recentIncomeRows,
    pendingVerificationRows,
    pendingSalaryRows,
    verifiedActivityRows,
    pendingActivityRows,
  ] = await Promise.all([
    countActiveEmployees(db),
    countActiveSites(db),
    canViewVerification
      ? countPendingVerification(db, day)
      : Promise.resolve(0),
    canViewIncome
      ? getIncomeForPeriod(db, period.from, period.to)
      : Promise.resolve([]),
    canViewWork
      ? getVerifiedExpensesForPeriod(db, period.from, period.to)
      : Promise.resolve([]),
    canViewSalary
      ? getAllSalaryRows(db)
      : Promise.resolve([]),
    canViewWork
      ? getRecentWork(db, 5, day)
      : Promise.resolve([]),
    canViewWork
      ? getRecentExpenses(db, 5, day)
      : Promise.resolve([]),
    canViewIncome
      ? getRecentIncome(db, 5, day)
      : Promise.resolve([]),
    canViewVerification
      ? getPendingVerificationWork(db, 5, day)
      : Promise.resolve([]),
    canViewSalary
      ? getSalaryPendingRows(db)
      : Promise.resolve([]),
    canViewWork
      ? getWorkActivityRows(
          db,
          period.from,
          period.to,
          'VERIFIED',
        )
      : Promise.resolve([]),
    canViewWork
      ? getWorkActivityRows(
          db,
          period.from,
          period.to,
          'PENDING_VERIFICATION',
        )
      : Promise.resolve([]),
  ]);

  const incomeTotal = sumColumn(incomeRows, 'received_paise');
  const expenseTotal = sumColumn(expenseRows, 'amount_paise');
  const salaryPendingTotal = salaryRows.reduce(
    (total, row) =>
      total +
      Math.max(
        0,
        numberValue(row, 'amount_paise') -
          numberValue(row, 'paid_amount_paise'),
      ),
    0,
  );

  const employeeIds = [
    ...new Set([
      ...uniqueIds(verifiedActivityRows, 'surveyor_id'),
      ...uniqueIds(pendingActivityRows, 'surveyor_id'),
    ]),
  ];

  const siteIds = uniqueIds(verifiedActivityRows, 'site_id');

  const [employees, sites] = await Promise.all([
    canViewWork
      ? getEmployeesByIds(db, employeeIds)
      : Promise.resolve([]),
    canViewWork
      ? getSitesByIds(db, siteIds)
      : Promise.resolve([]),
  ]);

  const employeeActivity = canViewWork
    ? buildActivity(
        verifiedActivityRows,
        pendingActivityRows,
        employees,
      )
    : [];

  const activeSiteActivity = canViewWork
    ? buildActiveSites(verifiedActivityRows, sites)
    : [];

  const pendingSalaries = pendingSalaryRows
    .map((row) => {
      const employee = asRelation(row.employee);
      const pendingPaise = Math.max(
        0,
        numberValue(row, 'amount_paise') -
          numberValue(row, 'paid_amount_paise'),
      );

      return {
        id: stringValue(row, 'id'),
        employeeName: employee
          ? stringValue(employee, 'name')
          : '',
        periodMonth: stringValue(row, 'period_month'),
        pendingPaise,
      };
    })
    .filter((row) => row.pendingPaise > 0);

  return {
    period: {
      key: requestedPeriod,
      from: period.from,
      to: period.to,
      label: period.label,
    },
    counts: {
      activeEmployees,
      activeSites: activeSitesCount,
      pendingVerification: pendingVerificationCount,
    },
    money: {
      siteIncomePaise: canViewIncome ? incomeTotal : null,
      siteExpensePaise: canViewWork ? expenseTotal : null,
      netBalancePaise:
        canViewIncome && canViewWork
          ? incomeTotal - expenseTotal
          : null,
      salaryPendingPaise: canViewSalary
        ? salaryPendingTotal
        : null,
    },
    recent: {
      work: recentWorkRows.map(mapWorkEntry),
      expenses: recentExpenseRows.map(mapExpense),
      income: recentIncomeRows.map(mapIncome),
      pendingVerification: pendingVerificationRows.map(
        (row) => ({
          ...mapWorkEntry(row),
          canVerify:
            stringValue(
              asRelation(row.surveyor) ?? {},
              'id',
              stringValue(row, 'surveyor_id'),
            ) !== auth.employeeId,
        }),
      ),
    },
    pendingSalaries,
    employeeActivity,
    activeSites: activeSiteActivity,
  };
}

export async function getWorkerDashboard(
  db: SupabaseClient,
  auth: AuthContext,
) {
  const [
    myWork,
    pending,
    changesRequestedCount,
    verified,
    rejected,
    expenseRows,
    recentRows,
    changesRequestedRows,
    salaryRow,
  ] = await Promise.all([
    countWorkerWork(db, auth.employeeId),
    countWorkerWork(
      db,
      auth.employeeId,
      'PENDING_VERIFICATION',
    ),
    countWorkerWork(
      db,
      auth.employeeId,
      'CHANGES_REQUESTED',
    ),
    countWorkerWork(db, auth.employeeId, 'VERIFIED'),
    countWorkerWork(db, auth.employeeId, 'REJECTED'),
    getWorkerExpenses(db, auth.employeeId),
    getRecentWorkerWork(db, auth.employeeId, 5),
    getWorkerChangesRequested(db, auth.employeeId, 5),
    auth.salaryVisible
      ? getLatestWorkerSalary(db, auth.employeeId)
      : Promise.resolve(null),
  ]);

  const verifiedPaise = expenseRows
    .filter(
      (row) => stringValue(row, 'status') === 'VERIFIED',
    )
    .reduce(
      (total, row) =>
        total + numberValue(row, 'amount_paise'),
      0,
    );

  const pendingPaise = expenseRows
    .filter(
      (row) =>
        stringValue(row, 'status') ===
        'PENDING_VERIFICATION',
    )
    .reduce(
      (total, row) =>
        total + numberValue(row, 'amount_paise'),
      0,
    );

  return {
    employee: {
      name: auth.name,
      employeeCode: auth.employeeCode,
    },
    counts: {
      myWork,
      pending,
      changesRequested: changesRequestedCount,
      verified,
      rejected,
    },
    expense: {
      totalPaise: verifiedPaise + pendingPaise,
      verifiedPaise,
      pendingPaise,
    },
    recent: recentRows.map(mapWorkEntry),
    changesRequested: changesRequestedRows.map(mapWorkEntry),
    salary: salaryRow
      ? {
          periodMonth: stringValue(
            salaryRow,
            'period_month',
          ),
          amountPaise: numberValue(
            salaryRow,
            'amount_paise',
          ),
          status: stringValue(
            salaryRow,
            'status',
          ) as SalaryStatus,
        }
      : null,
  };
}