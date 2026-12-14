
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthContext, SiteStatus } from '../../types/env';
import { runBulk, type BulkResult } from '../../lib/bulk';
import { AppError, fromSupabaseError } from '../../lib/errors';
import { categoriesFromRow } from '../../lib/categories';
import { writeAudit } from '../../lib/audit';
import { hasPermission } from '../../middleware/rbac';
import {
  findDuplicateSite,
  findDuplicateSiteForUpdate,
  insertSite,
  listSites as repoListSites,
  getSiteById,
  updateSite as repoUpdateSite,
  updateSiteStatus as repoUpdateSiteStatus,
  listClientNames,
  getWorkRows,
  getExpenseRows,
  getIncomeRows,
  getSiteSummaryRows,
  getSiteAuditRows,
  getEmployeeNames,
} from './repo';
import type { SiteRow } from './repo';
import type {
  SiteListQuery,
  CreateSiteInput,
  UpdateSiteInput,
  UpdateSiteStatusInput,
  SiteRelatedListQuery,
} from './schemas';

export interface SiteDto {
  id: string;
  srNo: number;
  siteDate: string;
  location: string;
  name: string;
  clientName: string;
  status: SiteStatus;
  defaultRatePaise: number | null;
  statusReason: string | null;
  createdAt: string;
  updatedAt: string;
}

function toSiteDto(row: SiteRow): SiteDto {
  return {
    id: row.id,
    srNo: row.sr_no,
    siteDate: row.site_date,
    location: row.location,
    name: row.name,
    clientName: row.client_name,
    status: row.status,
    defaultRatePaise: row.default_rate_paise,
    statusReason: row.status_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function sumField(rows: unknown[], field: string): number {
  let total = 0;

  for (const item of rows) {
    if (typeof item !== 'object' || item === null) continue;
    const value = (item as Record<string, unknown>)[field];

    if (typeof value === 'number' && Number.isSafeInteger(value)) {
      total += value;
    } else if (typeof value === 'string' && /^\d+$/.test(value)) {
      total += Number(value);
    }
  }

  return total;
}

function getString(value: unknown, key: string): string | null {
  if (typeof value !== 'object' || value === null) return null;
  const result = (value as Record<string, unknown>)[key];
  return typeof result === 'string' ? result : null;
}

function getNumber(value: unknown, key: string): number | null {
  if (typeof value !== 'object' || value === null) return null;
  const result = (value as Record<string, unknown>)[key];

  if (typeof result === 'number') return result;
  if (typeof result === 'string' && /^\d+$/.test(result)) {
    return Number(result);
  }

  return null;
}

function getObject(value: unknown, key: string): unknown {
  if (typeof value !== 'object' || value === null) return null;
  return (value as Record<string, unknown>)[key] ?? null;
}

function mapWorkItem(value: unknown): Record<string, unknown> {
  const site = getObject(value, 'site');
  const surveyor = getObject(value, 'surveyor');
  const assistant = getObject(value, 'assistant');
  const expense = getObject(value, 'expense');

  // The embed is one-to-one, so PostgREST returns an object (older code
  // expected an array). Accept both.
  const firstExpense = Array.isArray(expense)
    ? expense[0]
    : typeof expense === 'object' && expense !== null
      ? expense
      : null;

  return {
    id: getString(value, 'id'),
    entryNo: getString(value, 'entry_no'),
    workDate: getString(value, 'work_date'),
    workTime: getString(value, 'work_time'),
    status: getString(value, 'status'),
    site: {
      id: getString(site, 'id'),
      name: getString(site, 'name'),
      clientName: getString(site, 'client_name'),
    },
    surveyor: {
      id: getString(surveyor, 'id'),
      name: getString(surveyor, 'name'),
      employeeCode: getString(surveyor, 'employee_code'),
    },
    assistant: assistant ? {
      id: getString(assistant, 'id'),
      name: getString(assistant, 'name'),
      employeeCode: getString(assistant, 'employee_code'),
    } : null,
    expense: firstExpense ? {
      id: getString(firstExpense, 'id'),
      expenseNo: getString(firstExpense, 'expense_no'),
      amountPaise: getNumber(firstExpense, 'amount_paise'),
      category: categoriesFromRow(firstExpense)[0],
      categories: categoriesFromRow(firstExpense),
      status: getString(firstExpense, 'status'),
    } : null,
    remarks: getString(value, 'remarks'),
    version: getNumber(value, 'version'),
    reviewReason: getString(value, 'review_reason'),
    submittedAt: getString(value, 'submitted_at'),
    verifiedAt: getString(value, 'verified_at'),
    createdAt: getString(value, 'created_at'),
  };
}

function mapExpenseItem(value: unknown): Record<string, unknown> {
  const employee = getObject(value, 'employee');
  const site = getObject(value, 'site');
  const workEntry = getObject(value, 'work_entry');

  return {
    id: getString(value, 'id'),
    expenseNo: getString(value, 'expense_no'),
    workEntryId: getString(value, 'work_entry_id'),
    workEntryNo: getString(workEntry, 'entry_no'),
    expenseDate: getString(value, 'expense_date'),
    amountPaise: getNumber(value, 'amount_paise'),
    category: categoriesFromRow(value)[0],
    categories: categoriesFromRow(value),
    remarks: getString(value, 'remarks'),
    status: getString(value, 'status'),
    voidReason: getString(value, 'void_reason'),
    employee: {
      id: getString(employee, 'id'),
      name: getString(employee, 'name'),
      employeeCode: getString(employee, 'employee_code'),
    },
    site: {
      id: getString(site, 'id'),
      name: getString(site, 'name'),
    },
    verifiedAt: getString(value, 'verified_at'),
    createdAt: getString(value, 'created_at'),
  };
}

function mapIncomeItem(value: unknown): Record<string, unknown> {
  const invoice = getObject(value, 'invoice');
  const site = getObject(value, 'site');

  return {
    id: getString(value, 'id'),
    incomeNo: getString(value, 'income_no'),
    siteId: getString(value, 'site_id'),
    siteName: getString(site, 'name'),
    clientName: getString(site, 'client_name'),
    incomeDate: getString(value, 'income_date'),
    amountPaise: getNumber(value, 'amount_paise'),
    receivedPaise: getNumber(value, 'received_paise'),
    reference: getString(value, 'reference'),
    remarks: getString(value, 'remarks'),
    status: getString(value, 'status'),
    invoiceId: getString(value, 'invoice_id'),
    invoiceNo: getString(invoice, 'invoice_no'),
    cancelReason: getString(value, 'cancel_reason'),
    createdAt: getString(value, 'created_at'),
  };
}

function mapAuditItem(
  value: unknown,
  actorNames: Map<string, string>,
): Record<string, unknown> {
  const actorId = getString(value, 'actor_id');
  const actorName = actorId ? actorNames.get(actorId) : undefined;

  return {
    id: getString(value, 'id'),
    action: getString(value, 'action'),
    entityType: getString(value, 'entity_type'),
    entityId: getString(value, 'entity_id'),
    summary: getString(value, 'summary'),
    actor: actorId && actorName
      ? { id: actorId, name: actorName }
      : null,
    oldValue: getObject(value, 'old_value'),
    newValue: getObject(value, 'new_value'),
    reason: getString(value, 'reason'),
    createdAt: getString(value, 'created_at'),
  };
}

async function requireExistingSite(
  db: SupabaseClient,
  siteId: string,
): Promise<SiteRow> {
  const site = await getSiteById(db, siteId);
  if (!site) throw AppError.notFound('Site');
  return site;
}

export async function listSites(
  db: SupabaseClient,
  query: SiteListQuery,
): Promise<{ rows: SiteDto[]; total: number }> {
  try {
    const result = await repoListSites(db, query);

    return {
      rows: result.rows.map(toSiteDto),
      total: result.total,
    };
  } catch (error) {
    throw fromSupabaseError(error as { message: string; code?: string });
  }
}

export async function getSite(
  db: SupabaseClient,
  siteId: string,
): Promise<SiteDto> {
  try {
    return toSiteDto(await requireExistingSite(db, siteId));
  } catch (error) {
    if (error instanceof Error && 'status' in error) throw error;
    throw fromSupabaseError(error as { message: string; code?: string });
  }
}

export async function createSite(
  db: SupabaseClient,
  auth: AuthContext,
  input: CreateSiteInput,
): Promise<SiteDto> {
  try {
    const duplicate = await findDuplicateSite(db, input);

    if (duplicate) {
      throw AppError.conflict('This site already exists.', 'DUPLICATE');
    }

    const site = await insertSite(db, input, auth.employeeId);

    await writeAudit(db, {
      actorId: auth.employeeId,
      action: 'SITE_CREATED',
      entityType: 'SITE',
      entityId: site.id,
      summary: `Admin created site ${site.name}`,
      newValue: {
        srNo: site.sr_no,
        siteDate: site.site_date,
        location: site.location,
        name: site.name,
        clientName: site.client_name,
        status: site.status,
        defaultRatePaise: site.default_rate_paise,
      },
    });

    return toSiteDto(site);
  } catch (error) {
    if (error instanceof Error && 'status' in error) throw error;
    throw fromSupabaseError(error as { message: string; code?: string });
  }
}

export async function editSite(
  db: SupabaseClient,
  auth: AuthContext,
  siteId: string,
  input: UpdateSiteInput,
): Promise<SiteDto> {
  try {
    const current = await requireExistingSite(db, siteId);
    const duplicate = await findDuplicateSiteForUpdate(db, siteId, input);

    if (duplicate) {
      throw AppError.conflict('This site already exists.', 'DUPLICATE');
    }

    const oldValue: Record<string, unknown> = {};
    const newValue: Record<string, unknown> = {};

    const fields: Array<{
      inputKey: keyof UpdateSiteInput;
      rowKey: keyof SiteRow;
      auditKey: string;
    }> = [
      { inputKey: 'siteDate', rowKey: 'site_date', auditKey: 'siteDate' },
      { inputKey: 'location', rowKey: 'location', auditKey: 'location' },
      { inputKey: 'name', rowKey: 'name', auditKey: 'name' },
      { inputKey: 'clientName', rowKey: 'client_name', auditKey: 'clientName' },
      {
        inputKey: 'defaultRatePaise',
        rowKey: 'default_rate_paise',
        auditKey: 'defaultRatePaise',
      },
    ];

    for (const field of fields) {
      const next = input[field.inputKey];
      if (next === undefined) continue;

      const previous = current[field.rowKey];

      if (previous !== next) {
        oldValue[field.auditKey] = previous;
        newValue[field.auditKey] = next;
      }
    }

    if (Object.keys(newValue).length === 0) {
      return toSiteDto(current);
    }

    const updated = await repoUpdateSite(db, siteId, input);

    await writeAudit(db, {
      actorId: auth.employeeId,
      action: 'SITE_UPDATED',
      entityType: 'SITE',
      entityId: siteId,
      summary: `Admin updated site ${updated.name}`,
      oldValue,
      newValue,
    });

    return toSiteDto(updated);
  } catch (error) {
    if (error instanceof Error && 'status' in error) throw error;
    throw fromSupabaseError(error as { message: string; code?: string });
  }
}

export async function changeSiteStatus(
  db: SupabaseClient,
  auth: AuthContext,
  siteId: string,
  input: UpdateSiteStatusInput,
): Promise<SiteDto> {
  try {
    const current = await requireExistingSite(db, siteId);

    if (current.status === input.status) {
      throw AppError.conflict(
        'The site is already in this status.',
        'INVALID_STATE',
      );
    }

    const reasonRequired =
      input.status === 'INACTIVE' ||
      (current.status === 'COMPLETED' && input.status === 'ACTIVE');

    if (reasonRequired && !input.reason) {
      throw AppError.validation({
        reason: ['A reason of 5 to 300 characters is required.'],
      });
    }

    const updated = await repoUpdateSiteStatus(
      db,
      siteId,
      input.status,
      input.reason ?? null,
    );

    await writeAudit(db, {
      actorId: auth.employeeId,
      action: 'SITE_STATUS_CHANGED',
      entityType: 'SITE',
      entityId: siteId,
      summary: `Admin changed site ${updated.name} from ${current.status} to ${updated.status}`,
      oldValue: {
        status: current.status,
        statusReason: current.status_reason,
      },
      newValue: {
        status: updated.status,
        statusReason: updated.status_reason,
      },
      reason: input.reason ?? null,
    });

    return toSiteDto(updated);
  } catch (error) {
    if (error instanceof Error && 'status' in error) throw error;
    throw fromSupabaseError(error as { message: string; code?: string });
  }
}

/**
 * Activates or deactivates many sites with one reason. Each goes through
 * changeSiteStatus, so the reason rule and the audit entry (one per site) are
 * the same as for a single change. One failure does not stop the rest.
 */
export async function bulkChangeSiteStatus(
  db: SupabaseClient,
  auth: AuthContext,
  ids: string[],
  status: 'ACTIVE' | 'INACTIVE',
  reason: string | null,
): Promise<BulkResult> {
  return runBulk(ids, (id) =>
    changeSiteStatus(db, auth, id, { status, ...(reason ? { reason } : {}) }),
  );
}

export async function getSiteClients(
  db: SupabaseClient,
  siteId?: string,
): Promise<string[]> {
  try {
    return await listClientNames(db, siteId);
  } catch (error) {
    throw fromSupabaseError(error as { message: string; code?: string });
  }
}

export async function getSiteSummary(
  db: SupabaseClient,
  auth: AuthContext,
  siteId: string,
): Promise<Record<string, unknown>> {
  try {
    await requireExistingSite(db, siteId);

    const canViewIncome = hasPermission(auth, 'income_management');
    const canViewWork =
      hasPermission(auth, 'work_expense_view') ||
      hasPermission(auth, 'verification');
    const canViewInvoices = hasPermission(auth, 'billing_management');

    const rows = await getSiteSummaryRows(db, siteId);

    const incomePaise = canViewIncome
      ? sumField(rows.income, 'received_paise')
      : null;

    const expensePaise = canViewWork
      ? sumField(rows.expenses, 'amount_paise')
      : null;

    const pendingIncomePaise = canViewIncome
      ? sumField(rows.pendingIncome, 'amount_paise') -
        sumField(rows.pendingIncome, 'received_paise')
      : null;

    const pendingExpensePaise = canViewWork
      ? sumField(rows.pendingExpenses, 'amount_paise')
      : null;

    const pendingWorkEntries = canViewWork ? rows.pendingWork.length : null;
    const verifiedWorkEntries = canViewWork ? rows.work.length : null;

    const visits = canViewWork
      ? new Set(
          rows.work
            .map((row) => getString(row, 'work_date'))
            .filter((date): date is string => date !== null),
        ).size
      : null;

    const lastWorkDate = canViewWork && rows.work.length > 0
      ? getString(rows.work[0], 'work_date')
      : null;

    return {
      siteId,
      verified: {
        incomePaise,
        expensePaise,
        netBalancePaise:
          incomePaise !== null && expensePaise !== null
            ? incomePaise - expensePaise
            : null,
      },
      pending: {
        expensePaise: pendingExpensePaise,
        workEntries: pendingWorkEntries,
        incomePaise: pendingIncomePaise,
      },
      counts: {
        verifiedWorkEntries,
        visits,
        invoices: canViewInvoices ? rows.invoicesCount : null,
      },
      lastWorkDate,
    };
  } catch (error) {
    if (error instanceof Error && 'status' in error) throw error;
    throw fromSupabaseError(error as { message: string; code?: string });
  }
}

export async function getSiteWork(
  db: SupabaseClient,
  siteId: string,
  query: SiteRelatedListQuery,
): Promise<{ rows: Record<string, unknown>[]; total: number }> {
  await requireExistingSite(db, siteId);
  const result = await getWorkRows(db, siteId, query);

  return {
    rows: result.rows.map(mapWorkItem),
    total: result.total,
  };
}

export async function getSiteExpenses(
  db: SupabaseClient,
  siteId: string,
  query: SiteRelatedListQuery,
): Promise<{ rows: Record<string, unknown>[]; total: number }> {
  await requireExistingSite(db, siteId);
  const result = await getExpenseRows(db, siteId, query);

  return {
    rows: result.rows.map(mapExpenseItem),
    total: result.total,
  };
}

export async function getSiteIncome(
  db: SupabaseClient,
  siteId: string,
  query: SiteRelatedListQuery,
): Promise<{ rows: Record<string, unknown>[]; total: number }> {
  await requireExistingSite(db, siteId);
  const result = await getIncomeRows(db, siteId, query);

  return {
    rows: result.rows.map(mapIncomeItem),
    total: result.total,
  };
}

export async function getSiteHistory(
  db: SupabaseClient,
  siteId: string,
  page: number,
  pageSize: number,
): Promise<{ rows: Record<string, unknown>[]; total: number }> {
  await requireExistingSite(db, siteId);

  const result = await getSiteAuditRows(db, siteId, page, pageSize);
  const actorIds = result.rows
    .map((row) => getString(row, 'actor_id'))
    .filter((id): id is string => id !== null);

  const actorNames = await getEmployeeNames(db, [...new Set(actorIds)]);

  return {
    rows: result.rows.map((row) => mapAuditItem(row, actorNames)),
    total: result.total,
  };
}
