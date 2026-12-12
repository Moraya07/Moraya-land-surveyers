
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthContext, Permission, Period } from '../types/env';
import { AppError, fromSupabaseError } from '../lib/errors';

export interface ReportFilters {
  period: Period;
  from: string;
  to: string;
  label: string;
  employeeId?: string;
  siteId?: string;
  client?: string;
  designation?: string;
  status?: string;
}

export interface ReportColumn {
  key: string;
  label: string;
  align: 'left' | 'right' | 'center';
  type: 'text' | 'date' | 'money' | 'number' | 'status';
}

/** Letterhead details printed at the top of every report. */
export interface ReportCompany {
  name: string;
  servicesLine: string;
  address: string;
  mobiles: string[];
  pan: string;
  email: string;
  gstin: string | null;
}

/** Bank details printed at the bottom of reports (same fields as the bill sheet). */
export interface ReportBank {
  accountHolder: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  branch: string;
  upiId: string | null;
}

export interface ReportResult {
  reportKey: string;
  title: string;
  generatedAt: string;
  official: boolean;
  period: { from: string; to: string; label: string };
  filters: Record<string, string | null>;
  subject: {
    employeeName?: string;
    employeeCode?: string;
    designation?: string;
    siteName?: string;
    siteLocation?: string;
    clientName?: string;
  } | null;
  columns: ReportColumn[];
  rows: Record<string, string | number | null>[];
  totals: Record<string, number>;
  pending: Record<string, number> | null;
  notes: string[];
  /** Added by the report routes; builders do not set it. */
  company?: ReportCompany;
  /** Added by the report routes: bank details. */
  bank?: ReportBank;
  /** Added by the report routes (JSON): signature image info. The image: GET /api/signature. */
  signature?: { contentType: string; updatedAt: string } | null;
  /** Added by the report routes: the footer note (invoice contact note from Settings). */
  contactNote?: string;
  /** Added by the export route only: the signature image bytes for PDF / Excel. */
  signatureImage?: { contentType: string; bytes: Uint8Array } | null;
}

export interface ReportContext {
  db: SupabaseClient;
  auth: AuthContext;
  filters: ReportFilters;
  now: Date;
}

export interface ReportDefinition {
  key: string;
  title: string;
  group: 'WORK' | 'EXPENSE' | 'INCOME' | 'SALARY' | 'FINANCIAL';
  requiredFilters: ('employeeId' | 'siteId')[];
  permissions: Permission[];
  build(ctx: ReportContext): Promise<ReportResult>;
}

export const REPORT_ROW_CAP = 2000;

export const EXCLUSION_NOTE =
  'Official totals include VERIFIED records only. Pending records are shown separately. Rejected and cancelled records are excluded.';

export async function fetchRows<T>(
  run: (
    from: number,
    to: number,
  ) => PromiseLike<{
    data: T[] | null;
    error: { message: string; code?: string } | null;
  }>,
): Promise<T[]> {
  const rows: T[] = [];

  const first = await run(0, 999);

  if (first.error) {
    throw fromSupabaseError(first.error);
  }

  rows.push(...(first.data ?? []));

  if (rows.length < 1000) {
    return rows;
  }

  const second = await run(1000, 1999);

  if (second.error) {
    throw fromSupabaseError(second.error);
  }

  rows.push(...(second.data ?? []));

  if (rows.length > REPORT_ROW_CAP) {
    throw new AppError(
      'REPORT_TOO_LARGE',
      422,
      'This report has too many rows. Narrow the date range or filters.',
    );
  }

  if (rows.length === REPORT_ROW_CAP) {
    const overflow = await run(2000, 2000);

    if (overflow.error) {
      throw fromSupabaseError(overflow.error);
    }

    if ((overflow.data ?? []).length > 0) {
      throw new AppError(
        'REPORT_TOO_LARGE',
        422,
        'This report has too many rows. Narrow the date range or filters.',
      );
    }
  }

  return rows;
}

function filterValue(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  return String(value);
}

export function buildResult(
  def: { key: string; title: string },
  ctx: ReportContext,
  parts: {
    official?: boolean;
    subject?: ReportResult['subject'];
    columns: ReportColumn[];
    rows: Record<string, string | number | null>[];
    totals: Record<string, number>;
    pending?: Record<string, number> | null;
    notes?: string[];
  },
): ReportResult {
  const columnKeys = new Set(parts.columns.map((column) => column.key));

  for (const row of parts.rows) {
    for (const key of Object.keys(row)) {
      if (!columnKeys.has(key)) {
        throw AppError.internal();
      }
    }

    for (const key of columnKeys) {
      if (!(key in row)) {
        throw AppError.internal();
      }
    }
  }

  const filters: Record<string, string | null> = {};

  for (const key of Object.keys(ctx.filters)) {
    filters[key] = filterValue(
      ctx.filters[key as keyof ReportFilters],
    );
  }

  const notes = [
    EXCLUSION_NOTE,
    ...(parts.notes ?? []),
  ];

  return {
    reportKey: def.key,
    title: def.title,
    generatedAt: ctx.now.toISOString(),
    official: parts.official ?? true,
    period: {
      from: ctx.filters.from,
      to: ctx.filters.to,
      label: ctx.filters.label,
    },
    filters,
    subject: parts.subject ?? null,
    columns: parts.columns,
    rows: parts.rows,
    totals: parts.totals,
    pending: parts.pending ?? null,
    notes: [...new Set(notes)],
  };
}
