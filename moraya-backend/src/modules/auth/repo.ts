import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthContext, Permission } from '../../types/env';
import { PERMISSIONS } from '../../types/env';
import { AppError } from '../../lib/errors';

export interface EmployeeAuthRow {
  id: string;
  user_id: string;
  employee_code: string;
  name: string;
  email: string;
  designation: string;
  role: AuthContext['role'];
  status: string;
  salary_visible: boolean;
  preferences: unknown;
  photo_updated_at: string | null;
}

export interface EmployeeProfileRow {
  designation: string;
  preferences: unknown;
  photo_updated_at: string | null;
}

export interface Preferences {
  language: 'en' | 'mr';
  theme: 'light' | 'dark';
}

const DEFAULT_PREFERENCES: Preferences = {
  language: 'en',
  theme: 'light',
};

function normalizePreferences(value: unknown): Preferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ...DEFAULT_PREFERENCES };
  }

  const source = value as Record<string, unknown>;

  return {
    language: source.language === 'mr' ? 'mr' : 'en',
    theme: source.theme === 'dark' ? 'dark' : 'light',
  };
}

function ensureActiveEmployee(
  employee: EmployeeAuthRow | null,
): asserts employee is EmployeeAuthRow {
  if (!employee || employee.status !== 'ACTIVE') {
    throw AppError.forbidden(
      'This account is not active. Please contact your administrator.',
      'ACCOUNT_INACTIVE',
    );
  }
}

export async function findEmployeeByUserId(
  db: SupabaseClient,
  userId: string,
): Promise<EmployeeAuthRow | null> {
  const { data, error } = await db
    .from('employees')
    .select(
      'id,user_id,employee_code,name,email,designation,role,status,salary_visible,preferences,photo_updated_at',
    )
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw AppError.internal();
  }

  return data as EmployeeAuthRow | null;
}

export async function getEmployeePermissions(
  db: SupabaseClient,
  employeeId: string,
  role: AuthContext['role'],
): Promise<Permission[]> {
  if (role === 'MAIN_ADMIN') {
    return [...PERMISSIONS];
  }

  if (role === 'WORKER') {
    return [];
  }

  const { data, error } = await db
    .from('employee_permissions')
    .select('permission')
    .eq('employee_id', employeeId);

  if (error) {
    throw AppError.internal();
  }

  const allowed = new Set<string>(PERMISSIONS);

  return (data ?? [])
    .map((row) => row.permission)
    .filter((permission): permission is Permission => allowed.has(permission));
}

export async function loadActiveEmployeeForUser(
  db: SupabaseClient,
  userId: string,
): Promise<{
  employee: EmployeeAuthRow;
  permissions: Permission[];
}> {
  const employee = await findEmployeeByUserId(db, userId);

  ensureActiveEmployee(employee);

  const permissions = await getEmployeePermissions(
    db,
    employee.id,
    employee.role,
  );

  return { employee, permissions };
}

export async function getEmployeeProfile(
  db: SupabaseClient,
  employeeId: string,
): Promise<EmployeeProfileRow> {
  const { data, error } = await db
    .from('employees')
    .select('designation,preferences,photo_updated_at')
    .eq('id', employeeId)
    .maybeSingle();

  if (error || !data) {
    throw AppError.internal();
  }

  return {
    designation: data.designation,
    preferences: data.preferences,
    photo_updated_at: data.photo_updated_at ?? null,
  };
}

export async function updateEmployeePreferences(
  db: SupabaseClient,
  employeeId: string,
  changes: Partial<Preferences>,
): Promise<EmployeeProfileRow> {
  const current = await getEmployeeProfile(db, employeeId);
  const merged = {
    ...normalizePreferences(current.preferences),
    ...changes,
  };

  const { data, error } = await db
    .from('employees')
    .update({ preferences: merged })
    .eq('id', employeeId)
    .select('designation,preferences,photo_updated_at')
    .single();

  if (error || !data) {
    throw AppError.internal();
  }

  return {
    designation: data.designation,
    preferences: data.preferences,
    photo_updated_at: data.photo_updated_at ?? null,
  };
}

export function toMePayload(
  auth: AuthContext,
  profile: EmployeeProfileRow,
) {
  return {
    employeeId: auth.employeeId,
    employeeCode: auth.employeeCode,
    name: auth.name,
    email: auth.email,
    designation: profile.designation,
    role: auth.role,
    status: auth.status,
    permissions: auth.permissions,
    salaryVisible: auth.salaryVisible,
    preferences: normalizePreferences(profile.preferences),
    photoUpdatedAt: profile.photo_updated_at,
  };
}