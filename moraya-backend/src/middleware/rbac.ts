
import type { MiddlewareHandler } from 'hono';
import type { SupabaseClient } from '@supabase/supabase-js';

import type {
  AppEnv,
  AuthContext,
  Permission,
  Role,
} from '../types/env';

import { PERMISSIONS } from '../types/env';
import { AppError } from '../lib/errors';
import { getAuth } from './auth';

/**
 * Complete list of permissions supported by the backend.
 */
export const ALL_PERMISSIONS: Permission[] = [...PERMISSIONS];

/**
 * Permission descriptions displayed by the frontend.
 *
 * The order and wording match the B3 specification.
 */
export const PERMISSION_CATALOG: {
  key: Permission;
  label: string;
  description: string;
}[] = [
  {
    key: 'employee_management',
    label: 'Employee management',
    description: 'Create and manage worker accounts',
  },
  {
    key: 'site_management',
    label: 'Site management',
    description: 'Create and edit sites',
  },
  {
    key: 'work_expense_view',
    label: 'View work and expenses',
    description: 'See work entries and expenses',
  },
  {
    key: 'verification',
    label: 'Verification',
    description: 'Approve, reject or request changes on submissions',
  },
  {
    key: 'income_management',
    label: 'Income management',
    description: 'Record and edit site income',
  },
  {
    key: 'salary_management',
    label: 'Salary management',
    description: 'Record and edit salary',
  },
  {
    key: 'billing_management',
    label: 'Billing',
    description: 'Create invoices and record payments',
  },
  {
    key: 'report_view',
    label: 'View reports',
    description: 'Open and preview reports',
  },
  {
    key: 'export',
    label: 'Export reports',
    description: 'Download PDF and Excel',
  },
  {
    key: 'audit_view',
    label: 'Audit logs',
    description: 'View the audit trail',
  },
];

const FORBIDDEN_MESSAGE =
  'You do not have access to this feature.';

const MANAGE_ACCOUNT_MESSAGE =
  'Only the Main Admin can manage this account.';

/**
 * Checks whether an authenticated user is an administrator.
 *
 * Both MAIN_ADMIN and SUB_ADMIN are administrators.
 */
export function isAdmin(auth: AuthContext): boolean {
  return (
    auth.role === 'MAIN_ADMIN' ||
    auth.role === 'SUB_ADMIN'
  );
}

/**
 * Checks whether an authenticated user is the Main Admin.
 */
export function isMainAdmin(auth: AuthContext): boolean {
  return auth.role === 'MAIN_ADMIN';
}

/**
 * Checks whether a user has a particular permission.
 *
 * MAIN_ADMIN always has every permission.
 * SUB_ADMIN must have the permission explicitly assigned.
 * WORKER never has permissions.
 */
export function hasPermission(
  auth: AuthContext,
  perm: Permission,
): boolean {
  if (auth.role === 'MAIN_ADMIN') {
    return true;
  }

  if (auth.role === 'WORKER') {
    return false;
  }

  return auth.permissions.includes(perm);
}

/**
 * Requires the authenticated user's role to match
 * at least one of the supplied roles.
 */
export function requireRole(
  ...roles: Role[]
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const auth = getAuth(c);

    if (!roles.includes(auth.role)) {
      throw AppError.forbidden(FORBIDDEN_MESSAGE);
    }

    await next();
  };
}

/**
 * Requires at least one of the supplied permissions.
 *
 * MAIN_ADMIN always passes.
 * WORKER always fails.
 * SUB_ADMIN passes when they have ANY listed permission.
 *
 * Does not disclose which permission is missing.
 */
export function requirePermission(
  ...perms: Permission[]
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const auth = getAuth(c);

    if (auth.role === 'MAIN_ADMIN') {
      await next();
      return;
    }

    if (auth.role === 'WORKER') {
      throw AppError.forbidden(FORBIDDEN_MESSAGE);
    }

    const allowed = perms.some((perm) =>
      hasPermission(auth, perm),
    );

    if (!allowed) {
      throw AppError.forbidden(FORBIDDEN_MESSAGE);
    }

    await next();
  };
}

/**
 * Requires an authenticated administrator.
 *
 * MAIN_ADMIN and SUB_ADMIN are allowed.
 * WORKER is denied.
 */
export function requireAdmin(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const auth = getAuth(c);

    if (!isAdmin(auth)) {
      throw AppError.forbidden(FORBIDDEN_MESSAGE);
    }

    await next();
  };
}

/**
 * Prevents an employee from performing a restricted
 * operation on their own employee account.
 *
 * Defaults:
 * code = FORBIDDEN
 * message = You cannot do this to your own account.
 */
export function assertNotSelf(
  auth: AuthContext,
  targetEmployeeId: string,
  code = 'FORBIDDEN',
  msg = 'You cannot do this to your own account.',
): void {
  if (auth.employeeId === targetEmployeeId) {
    throw AppError.forbidden(msg, code);
  }
}

/**
 * Determines whether the authenticated administrator
 * can manage the target employee.
 *
 * MAIN_ADMIN:
 *   Can manage every employee role.
 *
 * SUB_ADMIN:
 *   Must have employee_management permission.
 *   Can manage WORKER accounts only.
 *
 * WORKER:
 *   Cannot manage employee accounts.
 */
export function assertCanManageEmployee(
  auth: AuthContext,
  target: { role: Role },
): void {
  if (auth.role === 'MAIN_ADMIN') {
    return;
  }

  if (
    auth.role === 'SUB_ADMIN' &&
    hasPermission(auth, 'employee_management') &&
    target.role === 'WORKER'
  ) {
    return;
  }

  throw AppError.forbidden(MANAGE_ACCOUNT_MESSAGE);
}

/**
 * Counts active MAIN_ADMIN employee accounts.
 *
 * Uses a head-only exact count query.
 * Does not retrieve employee records.
 */
export async function countMainAdmins(
  db: SupabaseClient,
): Promise<number> {
  const { count, error } = await db
    .from('employees')
    .select('id', {
      count: 'exact',
      head: true,
    })
    .eq('role', 'MAIN_ADMIN')
    .eq('status', 'ACTIVE');

  if (error) {
    throw AppError.internal();
  }

  return count ?? 0;
}

/**
 * Prevents actions against the MAIN_ADMIN account.
 *
 * Example:
 * assertTargetNotMainAdmin(target, 'deactivated');
 *
 * Throws LAST_MAIN_ADMIN conflict.
 */
export function assertTargetNotMainAdmin(
  target: { role: Role },
  action: string,
): void {
  if (target.role === 'MAIN_ADMIN') {
    throw AppError.conflict(
      `The Main Admin account cannot be ${action}.`,
      'LAST_MAIN_ADMIN',
    );
  }
}
