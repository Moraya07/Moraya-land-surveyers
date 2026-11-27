
import type { VerificationStatus } from '../types/env';
import type {
  ReportColumn,
  ReportContext,
  ReportDefinition,
  ReportResult,
} from './core';
import { buildResult, fetchRows } from './core';

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const SELECT_WORK = `
  id,
  entry_no,
  work_date,
  work_time,
  status,
  remarks,
  surveyor_id,
  assistant_id,
  version,
  created_at,
  site:sites!site_id(id,name,location,client_name),
  surveyor:employees!surveyor_id(id,name,employee_code,designation),
  assistant:employees!assistant_id(id,name,employee_code,designation),
  expense:expenses(id,expense_no,amount_paise,category,status)
`;

const PERSONAL_COLUMNS: ReportColumn[] = [
  { key: 'date', label: 'Date', align: 'left', type: 'date' },
  { key: 'entryNo', label: 'Entry No', align: 'left', type: 'text' },
  { key: 'site', label: 'Site', align: 'left', type: 'text' },
  { key: 'role', label: 'Role', align: 'left', type: 'text' },
  { key: 'otherPerson', label: 'Other Person', align: 'left', type: 'text' },
  { key: 'time', label: 'Time', align: 'left', type: 'text' },
  { key: 'expensePaise', label: 'Expense', align: 'right', type: 'money' },
  { key: 'remarks', label: 'Remarks', align: 'left', type: 'text' },
];

const OVERALL_EMPLOYEE_COLUMNS: ReportColumn[] = [
  { key: 'employee', label: 'Employee', align: 'left', type: 'text' },
  { key: 'employeeCode', label: 'Employee Code', align: 'left', type: 'text' },
  { key: 'designation', label: 'Designation', align: 'left', type: 'text' },
  { key: 'asSurveyor', label: 'As Surveyor', align: 'right', type: 'number' },
  { key: 'asAssistant', label: 'As Assistant', align: 'right', type: 'number' },
  { key: 'totalEntries', label: 'Total Entries', align: 'right', type: 'number' },
  { key: 'expensePaise', label: 'Expense', align: 'right', type: 'money' },
];

const SITE_COLUMNS: ReportColumn[] = [
  { key: 'date', label: 'Date', align: 'left', type: 'date' },
  { key: 'entryNo', label: 'Entry No', align: 'left', type: 'text' },
  { key: 'surveyor', label: 'Surveyor', align: 'left', type: 'text' },
  { key: 'assistant', label: 'Assistant', align: 'left', type: 'text' },
  { key: 'time', label: 'Time', align: 'left', type: 'text' },
  { key: 'expensePaise', label: 'Expense', align: 'right', type: 'money' },
  { key: 'remarks', label: 'Remarks', align: 'left', type: 'text' },
];

const OVERALL_SITE_COLUMNS: ReportColumn[] = [
  { key: 'site', label: 'Site', align: 'left', type: 'text' },
  { key: 'clientName', label: 'Client', align: 'left', type: 'text' },
  { key: 'workEntries', label: 'Work Entries', align: 'right', type: 'number' },
  { key: 'visits', label: 'Visits', align: 'right', type: 'number' },
  { key: 'expensePaise', label: 'Expense', align: 'right', type: 'money' },
];

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : 0;
}

function relation(value: unknown): Row | null {
  if (Array.isArray(value)) {
    return (value[0] ?? null) as Row | null;
  }

  return value && typeof value === 'object'
    ? (value as Row)
    : null;
}

function siteOf(row: Row): Row | null {
  return relation(row.site);
}

function surveyorOf(row: Row): Row | null {
  return relation(row.surveyor);
}

function assistantOf(row: Row): Row | null {
  return relation(row.assistant);
}

function expenseOf(row: Row): Row | null {
  return relation(row.expense);
}

function employeeName(employee: Row | null): string {
  return str(employee?.name);
}

function employeeCode(employee: Row | null): string {
  return str(employee?.employee_code);
}

function employeeDesignation(employee: Row | null): string {
  return str(employee?.designation);
}

function siteName(row: Row): string {
  return str(siteOf(row)?.name);
}

function clientName(row: Row): string {
  return str(siteOf(row)?.client_name);
}

function workDate(row: Row): string {
  return str(row.work_date);
}

function entryNo(row: Row): string {
  return str(row.entry_no);
}

function workTime(row: Row): string {
  return str(row.work_time);
}

function remarks(row: Row): string {
  return str(row.remarks);
}

function statusOf(row: Row): string {
  return str(row.status);
}

function expensePaise(row: Row): number {
  const expense = expenseOf(row);

  if (!expense) {
    return 0;
  }

  if (str(expense.status) !== statusOf(row)) {
    return 0;
  }

  if (str(expense.status) === 'CANCELLED') {
    return 0;
  }

  return num(expense.amount_paise);
}

function isOfficial(status: string): boolean {
  return status === 'VERIFIED';
}

function selectedStatus(filters: ReportContext['filters']): string {
  return filters.status || 'VERIFIED';
}

function reportNotes(status: string): string[] {
  if (isOfficial(status)) {
    return [];
  }

  return [`Not official: showing ${status} records.`];
}

function distinctVisits(rows: Row[]): number {
  const visits = new Set<string>();

  for (const row of rows) {
    const siteId = str(siteOf(row)?.id);
    const date = workDate(row);

    if (siteId && date) {
      visits.add(`${siteId}:${date}`);
    }
  }

  return visits.size;
}

function sortOldest(rows: Row[]): Row[] {
  return [...rows].sort((a, b) => {
    const dateCompare = workDate(a).localeCompare(workDate(b));

    if (dateCompare !== 0) {
      return dateCompare;
    }

    return entryNo(a).localeCompare(entryNo(b));
  });
}

function baseSiteClientFilters(
  rows: Row[],
  filters: ReportContext['filters'],
): Row[] {
  return rows.filter((row) => {
    if (filters.siteId && str(siteOf(row)?.id) !== filters.siteId) {
      return false;
    }

    if (filters.client && clientName(row) !== filters.client) {
      return false;
    }

    return true;
  });
}

function surveyorFilters(
  rows: Row[],
  filters: ReportContext['filters'],
): Row[] {
  return rows.filter((row) => {
    const surveyor = surveyorOf(row);

    if (filters.employeeId && str(row.surveyor_id) !== filters.employeeId) {
      return false;
    }

    if (
      filters.designation &&
      employeeDesignation(surveyor) !== filters.designation
    ) {
      return false;
    }

    return true;
  });
}

async function loadRows(
  ctx: ReportContext,
  status: string,
): Promise<Row[]> {
  return fetchRows<Row>((from, to) =>
    ctx.db
      .from('work_entries')
      .select(SELECT_WORK)
      .eq('status', status as VerificationStatus)
      .gte('work_date', ctx.filters.from)
      .lte('work_date', ctx.filters.to)
      .order('work_date', { ascending: true })
      .order('entry_no', { ascending: true })
      .range(from, to),
  );
}

async function loadPendingRows(
  db: ReportContext['db'],
  filters: ReportContext['filters'],
): Promise<Row[]> {
  const pendingStatuses = [
    'PENDING_VERIFICATION',
    'CHANGES_REQUESTED',
  ];

  const results: Row[] = [];

  for (const status of pendingStatuses) {
    const rows = await fetchRows<Row>((from, to) =>
      db
        .from('work_entries')
        .select(SELECT_WORK)
        .eq('status', status as VerificationStatus)
        .gte('work_date', filters.from)
        .lte('work_date', filters.to)
        .order('work_date', { ascending: true })
        .order('entry_no', { ascending: true })
        .range(from, to),
    );

    results.push(...rows);
  }

  return results;
}

async function loadEmployee(
  db: ReportContext['db'],
  employeeId: string,
): Promise<Row | null> {
  const { data, error } = await db
    .from('employees')
    .select('id,name,employee_code,designation')
    .eq('id', employeeId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data as Row | null;
}

async function loadSite(
  db: ReportContext['db'],
  siteId: string,
): Promise<Row | null> {
  const { data, error } = await db
    .from('sites')
    .select('id,name,location,client_name')
    .eq('id', siteId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data as Row | null;
}

function pendingTotals(rows: Row[]): {
  workEntries: number;
  expensePaise: number;
} {
  const ids = new Set<string>();
  let totalExpense = 0;

  for (const row of rows) {
    const id = str(row.id);

    if (!id || ids.has(id)) {
      continue;
    }

    ids.add(id);
    totalExpense += expensePaise(row);
  }

  return {
    workEntries: ids.size,
    expensePaise: totalExpense,
  };
}

function aggregateOverallSite(rows: Row[]): {
  rows: Row[];
  totals: Record<string, number>;
} {
  const groups = new Map<string, Row[]>();

  for (const row of rows) {
    const site = siteOf(row);
    const id = str(site?.id);

    if (!id) {
      continue;
    }

    const group = groups.get(id) ?? [];
    group.push(row);
    groups.set(id, group);
  }

  const resultRows: Row[] = [];
  let workEntries = 0;
  let visits = 0;
  let totalExpense = 0;

  for (const [, siteRows] of groups) {
    const first = siteRows[0];

    if (!first) {
      continue;
    }

    const site = siteOf(first);

    const count = siteRows.length;
    const siteVisits = new Set(
      siteRows.map((row) => workDate(row)).filter(Boolean),
    ).size;

    const siteExpense = siteRows.reduce(
      (sum, row) => sum + expensePaise(row),
      0,
    );

    resultRows.push({
      site: str(site?.name),
      clientName: str(site?.client_name),
      workEntries: count,
      visits: siteVisits,
      expensePaise: siteExpense,
    });

    workEntries += count;
    visits += siteVisits;
    totalExpense += siteExpense;
  }

  resultRows.sort((a, b) =>
    str(a.site).localeCompare(str(b.site)),
  );

  return {
    rows: resultRows,
    totals: {
      workEntries,
      visits,
      expensePaise: totalExpense,
    },
  };
}

function employeeIdentity(
  row: Row,
  role: 'surveyor' | 'assistant',
): Row | null {
  return role === 'surveyor' ? surveyorOf(row) : assistantOf(row);
}

interface EmployeeAggregate {
  employee: Row;
  surveyorRows: Row[];
  assistantRows: Row[];
}

function aggregateEmployees(rows: Row[]): Map<string, EmployeeAggregate> {
  const aggregates = new Map<string, EmployeeAggregate>();

  for (const row of rows) {
    for (const role of ['surveyor', 'assistant'] as const) {
      const employee = employeeIdentity(row, role);
      const id = str(employee?.id);

      if (!id || !employee) {
        continue;
      }

      let aggregate = aggregates.get(id);

      if (!aggregate) {
        aggregate = {
          employee,
          surveyorRows: [],
          assistantRows: [],
        };

        aggregates.set(id, aggregate);
      }

      if (role === 'surveyor') {
        aggregate.surveyorRows.push(row);
      } else {
        aggregate.assistantRows.push(row);
      }
    }
  }

  return aggregates;
}

function filterEmployeeAggregates(
  aggregates: Map<string, EmployeeAggregate>,
  filters: ReportContext['filters'],
): Map<string, EmployeeAggregate> {
  const result = new Map<string, EmployeeAggregate>();

  for (const [id, aggregate] of aggregates) {
    if (filters.employeeId && id !== filters.employeeId) {
      continue;
    }

    if (
      filters.designation &&
      employeeDesignation(aggregate.employee) !== filters.designation
    ) {
      continue;
    }

    result.set(id, aggregate);
  }

  return result;
}

function employeeAggregateRows(
  aggregates: Map<string, EmployeeAggregate>,
): {
  rows: Row[];
  totals: Record<string, number>;
} {
  const rows: Row[] = [];

  let asSurveyor = 0;
  let asAssistant = 0;
  let totalEntries = 0;
  let totalExpense = 0;

  for (const aggregate of aggregates.values()) {
    const surveyorCount = aggregate.surveyorRows.length;
    const assistantCount = aggregate.assistantRows.length;

    const entryIds = new Set<string>();

    for (const row of aggregate.surveyorRows) {
      entryIds.add(str(row.id));
    }

    for (const row of aggregate.assistantRows) {
      entryIds.add(str(row.id));
    }

    const employeeEntries = entryIds.size;

    const expense = aggregate.surveyorRows.reduce(
      (sum, row) => sum + expensePaise(row),
      0,
    );

    rows.push({
      employee: employeeName(aggregate.employee),
      employeeCode: employeeCode(aggregate.employee),
      designation: employeeDesignation(aggregate.employee),
      asSurveyor: surveyorCount,
      asAssistant: assistantCount,
      totalEntries: employeeEntries,
      expensePaise: expense,
    });

    asSurveyor += surveyorCount;
    asAssistant += assistantCount;
    totalEntries += employeeEntries;
    totalExpense += expense;
  }

  rows.sort((a, b) =>
    str(a.employee).localeCompare(str(b.employee)),
  );

  return {
    rows,
    totals: {
      asSurveyor,
      asAssistant,
      totalEntries,
      expensePaise: totalExpense,
    },
  };
}

async function buildOverallWorkSite(
  ctx: ReportContext,
): Promise<ReportResult> {
  const status = selectedStatus(ctx.filters);

  const rows = await loadRows(ctx, status);

  const filtered = surveyorFilters(
    baseSiteClientFilters(rows, ctx.filters),
    ctx.filters,
  );

  const aggregated = aggregateOverallSite(filtered);

  let pending: ReportResult['pending'] = null;

  if (isOfficial(status)) {
    const pendingRows = await loadPendingRows(ctx.db, ctx.filters);

    const pendingFiltered = surveyorFilters(
      baseSiteClientFilters(pendingRows, ctx.filters),
      ctx.filters,
    );

    pending = pendingTotals(pendingFiltered);
  }

  return buildResult(
    {
      key: 'overall-work-site',
      title: 'Overall Work/Site Invoice',
    },
    ctx,
    {
      official: isOfficial(status),
      columns: OVERALL_SITE_COLUMNS,
      rows: aggregated.rows,
      totals: aggregated.totals,
      pending,
      notes: reportNotes(status),
    },
  );
}

async function buildPersonalEmployeeWork(
  ctx: ReportContext,
): Promise<ReportResult> {
  const employeeId = ctx.filters.employeeId;

  if (!employeeId) {
    throw new Error('Select an employee.');
  }

  const employee = await loadEmployee(ctx.db, employeeId);

  if (!employee) {
    throw new Error('Employee was not found.');
  }

  const status = selectedStatus(ctx.filters);

  const loaded = await loadRows(ctx, status);

  const employeeRows = loaded.filter(
    (row) =>
      str(row.surveyor_id) === employeeId ||
      str(row.assistant_id) === employeeId,
  );

  const scopedRows = baseSiteClientFilters(
    employeeRows,
    ctx.filters,
  );

  const designationFiltered = ctx.filters.designation
    ? employeeDesignation(employee) === ctx.filters.designation
    : true;

  const filtered = designationFiltered
    ? sortOldest(scopedRows)
    : [];

  const reportRows: Row[] = filtered.map((row) => {
    const isSurveyor = str(row.surveyor_id) === employeeId;

    const other = isSurveyor
      ? assistantOf(row)
      : surveyorOf(row);

    return {
      date: workDate(row),
      entryNo: entryNo(row),
      site: siteName(row),
      role: isSurveyor ? 'Surveyor' : 'Assistant',
      otherPerson: employeeName(other),
      time: workTime(row),
      expensePaise: isSurveyor ? expensePaise(row) : null,
      remarks: remarks(row),
    };
  });

  const visits = distinctVisits(filtered);

  const totalExpense = filtered.reduce((sum, row) => {
    if (str(row.surveyor_id) !== employeeId) {
      return sum;
    }

    return sum + expensePaise(row);
  }, 0);

  let pending: ReportResult['pending'] = null;

  if (isOfficial(status)) {
    const pendingRows = await loadPendingRows(ctx.db, ctx.filters);

    const pendingEmployeeRows = pendingRows.filter(
      (row) =>
        str(row.surveyor_id) === employeeId ||
        str(row.assistant_id) === employeeId,
    );

    const pendingScoped = baseSiteClientFilters(
      pendingEmployeeRows,
      ctx.filters,
    );

    pending = pendingTotals(pendingScoped);
  }

  return buildResult(
    {
      key: 'personal-employee-work',
      title: 'Personal Employee Work Invoice',
    },
    ctx,
    {
      official: isOfficial(status),
      subject: {
        employeeName: employeeName(employee),
        employeeCode: employeeCode(employee),
        designation: employeeDesignation(employee),
      },
      columns: PERSONAL_COLUMNS,
      rows: reportRows,
      totals: {
        entries: filtered.length,
        visits,
        expensePaise: totalExpense,
      },
      pending,
      notes: reportNotes(status),
    },
  );
}

async function buildOverallEmployeeWork(
  ctx: ReportContext,
): Promise<ReportResult> {
  const status = selectedStatus(ctx.filters);

  const loaded = await loadRows(ctx, status);

  const scopedRows = baseSiteClientFilters(
    loaded,
    ctx.filters,
  );

  const aggregates = filterEmployeeAggregates(
    aggregateEmployees(scopedRows),
    ctx.filters,
  );

  const aggregated = employeeAggregateRows(aggregates);

  let pending: ReportResult['pending'] = null;

  if (isOfficial(status)) {
    const pendingRows = await loadPendingRows(ctx.db, ctx.filters);

    const pendingScoped = baseSiteClientFilters(
      pendingRows,
      ctx.filters,
    );

    const pendingAggregates = filterEmployeeAggregates(
      aggregateEmployees(pendingScoped),
      ctx.filters,
    );

    const pendingEntryIds = new Set<string>();
    const pendingSurveyorEntryIds = new Set<string>();
    let pendingExpensePaise = 0;

    for (const aggregate of pendingAggregates.values()) {
      for (const row of aggregate.surveyorRows) {
        const entryId = str(row.id);

        if (
          entryId &&
          !pendingSurveyorEntryIds.has(entryId)
        ) {
          pendingSurveyorEntryIds.add(entryId);
          pendingExpensePaise += expensePaise(row);
        }

        if (entryId) {
          pendingEntryIds.add(entryId);
        }
      }

      for (const row of aggregate.assistantRows) {
        const entryId = str(row.id);

        if (entryId) {
          pendingEntryIds.add(entryId);
        }
      }
    }

    pending = {
      workEntries: pendingEntryIds.size,
      expensePaise: pendingExpensePaise,
    };
  }

  return buildResult(
    {
      key: 'overall-employee-work',
      title: 'Overall Employee Work Invoice',
    },
    ctx,
    {
      official: isOfficial(status),
      columns: OVERALL_EMPLOYEE_COLUMNS,
      rows: aggregated.rows,
      totals: aggregated.totals,
      pending,
      notes: reportNotes(status),
    },
  );
}

async function buildSiteInvoice(
  ctx: ReportContext,
): Promise<ReportResult> {
  const siteId = ctx.filters.siteId;

  if (!siteId) {
    throw new Error('Select a site.');
  }

  const site = await loadSite(ctx.db, siteId);

  if (!site) {
    throw new Error('Site was not found.');
  }

  const status = selectedStatus(ctx.filters);

  const loaded = await loadRows(ctx, status);

  const filtered = sortOldest(
    surveyorFilters(
      baseSiteClientFilters(
        loaded.filter((row) => str(siteOf(row)?.id) === siteId),
        ctx.filters,
      ),
      ctx.filters,
    ),
  );

  const rows: Row[] = filtered.map((row) => ({
    date: workDate(row),
    entryNo: entryNo(row),
    surveyor: employeeName(surveyorOf(row)),
    assistant: employeeName(assistantOf(row)) || null,
    time: workTime(row),
    expensePaise: expensePaise(row),
    remarks: remarks(row),
  }));

  const totalExpense = filtered.reduce(
    (sum, row) => sum + expensePaise(row),
    0,
  );

  const visits = new Set(
    filtered.map((row) => workDate(row)).filter(Boolean),
  ).size;

  let pending: ReportResult['pending'] = null;

  if (isOfficial(status)) {
    const pendingRows = await loadPendingRows(ctx.db, ctx.filters);

    const pendingFiltered = surveyorFilters(
      baseSiteClientFilters(
        pendingRows.filter((row) => str(siteOf(row)?.id) === siteId),
        ctx.filters,
      ),
      ctx.filters,
    );

    pending = pendingTotals(pendingFiltered);
  }

  return buildResult(
    {
      key: 'site-invoice',
      title: 'Site Invoice',
    },
    ctx,
    {
      official: isOfficial(status),
      subject: {
        siteName: str(site.name),
        siteLocation: str(site.location),
        clientName: str(site.client_name),
      },
      columns: SITE_COLUMNS,
      rows,
      totals: {
        entries: filtered.length,
        visits,
        expensePaise: totalExpense,
      },
      pending,
      notes: reportNotes(status),
    },
  );
}

export const workReports: ReportDefinition[] = [
  {
    key: 'overall-work-site',
    title: 'Overall Work/Site Invoice',
    group: 'WORK',
    permissions: [],
    requiredFilters: [],
    build: buildOverallWorkSite,
  },
  {
    key: 'personal-employee-work',
    title: 'Personal Employee Work Invoice',
    group: 'WORK',
    permissions: [],
    requiredFilters: ['employeeId'],
    build: buildPersonalEmployeeWork,
  },
  {
    key: 'overall-employee-work',
    title: 'Overall Employee Work Invoice',
    group: 'WORK',
    permissions: [],
    requiredFilters: [],
    build: buildOverallEmployeeWork,
  },
  {
    key: 'site-invoice',
    title: 'Site Invoice',
    group: 'WORK',
    permissions: [],
    requiredFilters: ['siteId'],
    build: buildSiteInvoice,
  },
];
