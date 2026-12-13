
import { Hono } from 'hono';
import { z } from 'zod';

import type { AppEnv, Period } from '../types/env';
import type {
  ReportContext,
  ReportDefinition,
  ReportFilters,
} from './core';

import { AppError } from '../lib/errors';
import { ok } from '../lib/response';
import { resolvePeriod } from '../lib/dates';
import { requirePermission, hasPermission } from '../middleware/rbac';
import { getReport, REPORTS } from './registry';
import { ensureSalaryRecords } from '../modules/salary/fixedSalary';
import { getSettings } from '../modules/settings/service';

const reportQuerySchema = z.object({
  period: z.enum([
    'today',
    'this-week',
    'this-month',
    'previous-month',
    'this-fy',
    'all',
    'custom',
  ]).default('this-month'),
  from: z.string().optional(),
  to: z.string().optional(),
  employeeId: z.string().uuid().optional(),
  siteId: z.string().uuid().optional(),
  client: z.string().max(120).optional(),
  designation: z.string().max(60).optional(),
  status: z.string().max(30).optional(),
});

export function parseReportFilters(c: {
  req: {
    query(): Record<string, string>;
  };
}): ReportFilters {
  const query = c.req.query();

  const normalized: Record<string, string | undefined> = {};

  for (const [key, value] of Object.entries(query)) {
    normalized[key] = value === '' ? undefined : value;
  }

  const parsed = reportQuerySchema.safeParse(normalized);

  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};

    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || '_';

      fieldErrors[key] ??= [];
      fieldErrors[key].push(issue.message);
    }

    throw AppError.validation(fieldErrors);
  }

  const values = parsed.data;
  const period = values.period as Period;

  const resolved = resolvePeriod(
    period,
    values.from,
    values.to,
  );

  return {
    period,
    from: resolved.from,
    to: resolved.to,
    label: resolved.label,
    ...(values.employeeId
      ? { employeeId: values.employeeId }
      : {}),
    ...(values.siteId
      ? { siteId: values.siteId }
      : {}),
    ...(values.client !== undefined
      ? { client: values.client }
      : {}),
    ...(values.designation !== undefined
      ? { designation: values.designation }
      : {}),
    ...(values.status !== undefined
      ? { status: values.status }
      : {}),
  };
}

export function assertReportAccess(
  auth: ReportContext['auth'],
  def: ReportDefinition,
  extra?: 'export',
): void {
  if (!hasPermission(auth, 'report_view')) {
    throw AppError.forbidden();
  }

  for (const permission of def.permissions) {
    if (!hasPermission(auth, permission)) {
      throw AppError.forbidden();
    }
  }

  if (extra === 'export' && !hasPermission(auth, 'export')) {
    throw AppError.forbidden();
  }
}

function requiredFilterErrors(
  def: ReportDefinition,
  filters: ReportFilters,
): Record<string, string[]> {
  const errors: Record<string, string[]> = {};

  for (const required of def.requiredFilters) {
    if (!filters[required]) {
      errors[required] = [
        required === 'employeeId'
          ? 'Select an employee.'
          : 'Select a site.',
      ];
    }
  }

  return errors;
}

/** Reports that read salary records: create the missing months first. */
const SALARY_REPORTS = new Set([
  'individual-employee-salary',
  'overall-salary',
  'employee-salary-expense-summary',
  'overall-financial-summary',
]);

const reportsRoutes = new Hono<AppEnv>();

reportsRoutes.get(
  '/',
  requirePermission('report_view'),
  (c) => {
    const auth = c.get('auth');

    const available = REPORTS.filter((report) => {
      if (!hasPermission(auth, 'report_view')) {
        return false;
      }

      return report.permissions.every((permission) =>
        hasPermission(auth, permission),
      );
    });

    return ok(
      c,
      available.map((report) => ({
        key: report.key,
        title: report.title,
        group: report.group,
        requiredFilters: report.requiredFilters,
      })),
    );
  },
);

reportsRoutes.get(
  '/:reportKey',
  requirePermission('report_view'),
  async (c) => {
    const reportKey = c.req.param('reportKey');
    const def = getReport(reportKey);

    if (!def) {
      throw AppError.notFound('Report');
    }

    const auth = c.get('auth');

    assertReportAccess(auth, def);

    const filters = parseReportFilters(c);

    const missing = requiredFilterErrors(def, filters);

    if (Object.keys(missing).length > 0) {
      throw AppError.validation(missing);
    }

    const db = c.get('db');

    if (SALARY_REPORTS.has(def.key)) {
      await ensureSalaryRecords(db);
    }

    const ctx: ReportContext = {
      db,
      auth,
      filters,
      now: new Date(),
    };

    const data = await def.build(ctx);
    const settings = await getSettings(db);

    return ok(c, {
      ...data,
      company: {
        name: settings.company.name,
        servicesLine: settings.company.servicesLine,
        address: settings.company.address,
        mobiles: settings.company.mobiles,
        pan: settings.company.pan,
        email: settings.company.email,
        gstin: settings.company.gstin,
      },
      bank: settings.bank,
      signature: settings.signature,
      contactNote:
        typeof settings.invoice.contactNote === 'string'
          ? settings.invoice.contactNote
          : '',
    });
  },
);

export { reportsRoutes };
