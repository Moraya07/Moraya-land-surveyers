import type { Context, MiddlewareHandler } from 'hono';

import type {
  AppEnv,
  AuthContext,
  Permission,
  Role,
} from '../types/env';

import { PERMISSIONS } from '../types/env';
import { AppError } from '../lib/errors';
import { getAdminClient } from '../lib/supabase';

interface EmployeePermissionRow {
  permission: unknown;
}

interface EmployeeAuthRow {
  id: string;
  user_id: string;
  employee_code: string;
  name: string;
  email: string;
  role: unknown;
  status: unknown;
  salary_visible: boolean;
  employee_permissions: EmployeePermissionRow[] | null;
}

const ACCOUNT_INACTIVE_MESSAGE =
  'This account is not active. Please contact your administrator.';

const SESSION_EXPIRED_MESSAGE =
  'Your session has expired. Please sign in again.';

function isRole(value: unknown): value is Role {
  return (
    value === 'MAIN_ADMIN' ||
    value === 'SUB_ADMIN' ||
    value === 'WORKER'
  );
}

function isPermission(value: unknown): value is Permission {
  return (
    typeof value === 'string' &&
    (PERMISSIONS as readonly string[]).includes(value)
  );
}

/**
 * Extracts a Supabase access token from an Authorization header.
 *
 * Accepts case-insensitive Bearer schemes and trims whitespace.
 * Returns null for missing or malformed headers.
 */
export function extractBearer(
  header: string | undefined,
): string | null {
  if (!header) {
    return null;
  }

  const match = header.trim().match(/^Bearer\s+(.+)$/i);

  if (!match) {
    return null;
  }

  const token = match[1]?.trim();

  return token ? token : null;
}

/**
 * Builds the trusted AuthContext from a verified employee row.
 *
 * This function is pure: it does not access Supabase,
 * Hono context, request headers, or environment bindings.
 */
export function buildAuthContext(
  row: EmployeeAuthRow,
  userId: string,
): AuthContext {
  if (!isRole(row.role)) {
    throw AppError.internal();
  }

  let permissions: Permission[] = [];

  if (row.role === 'MAIN_ADMIN') {
    permissions = [...PERMISSIONS];
  } else if (row.role === 'SUB_ADMIN') {
    permissions = (row.employee_permissions ?? [])
      .map((item) => item.permission)
      .filter(isPermission);
  }

  // WORKER always receives an empty permissions array.
  // Stored employee_permissions are deliberately ignored.

  return {
    userId,
    employeeId: row.id,
    employeeCode: row.employee_code,
    name: row.name,
    email: row.email,
    role: row.role,
    status: 'ACTIVE',
    permissions,
    salaryVisible: row.salary_visible,
  };
}

/**
 * Returns the authenticated user's trusted context.
 *
 * Must be called after requireAuth has executed.
 */
export function getAuth(c: Context<AppEnv>): AuthContext {
  const auth = c.get('auth');

  if (!auth) {
    throw AppError.unauthenticated();
  }

  return auth;
}

/**
 * Verifies the Supabase access token and loads the active employee.
 *
 * Every protected request performs exactly two Supabase calls:
 * 1. auth.getUser(token)
 * 2. employees query with embedded employee_permissions
 *
 * Identity is never cached between requests.
 */
export const requireAuth: MiddlewareHandler<AppEnv> = async (
  c,
  next,
) => {
  // 1. Extract the Bearer token.
  const authorization = c.req.header('Authorization');
  const token = extractBearer(authorization);

  if (!token) {
    throw AppError.unauthenticated();
  }

  // Create the service-role client inside the Worker.
  const db = getAdminClient(c.env);

  // 2. Verify the token with Supabase Auth.
  const {
    data: authData,
    error: authError,
  } = await db.auth.getUser(token);

  if (authError || !authData.user) {
    throw AppError.unauthenticated(SESSION_EXPIRED_MESSAGE);
  }

  const userId = authData.user.id;

  // 3. Load the employee associated with the verified user.
  const {
    data: employeeData,
    error: employeeError,
  } = await db
    .from('employees')
    .select(
      'id, user_id, employee_code, name, email, role, status, salary_visible, employee_permissions!employee_permissions_employee_id_fkey(permission)',
    )
    .eq('user_id', userId)
    .maybeSingle();

  if (employeeError) {
    throw AppError.internal();
  }

  const employee = employeeData as unknown as EmployeeAuthRow | null;

  // 4. Reject missing or inactive employee accounts.
  if (!employee || employee.status !== 'ACTIVE') {
    throw AppError.forbidden(
      ACCOUNT_INACTIVE_MESSAGE,
      'ACCOUNT_INACTIVE',
    );
  }

  // 5. Build the trusted authentication context.
  const auth = buildAuthContext(employee, userId);

  // Attach trusted context and database client to Hono.
  c.set('auth', auth);
  c.set('db', db);

  await next();
};