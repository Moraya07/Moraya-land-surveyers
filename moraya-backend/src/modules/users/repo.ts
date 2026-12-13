
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Permission, Role } from '../../types/env';
import { applyDefaultEmployeeOrder } from '../../lib/employeeOrder';

export interface UserRow {
  id: string;
  employee_code: string;
  name: string;
  email: string;
  designation: string;
  role: Role;
  status: 'ACTIVE' | 'INACTIVE' | 'REVOKED';
  created_at: string;
  photo_updated_at: string | null;
}

export interface PermissionRow {
  employee_id: string;
  permission: Permission;
  granted_by: string;
  granted_at: string;
}

export interface UserPermission {
  permission: Permission;
  grantedAt: string;
  grantedBy: { id: string; name: string } | null;
}

export interface UserDto {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  designation: string;
  role: Role;
  status: 'ACTIVE' | 'INACTIVE' | 'REVOKED';
  photoUpdatedAt: string | null;
  permissions: Permission[];
}

export interface UserDetailDto extends Omit<UserDto, 'permissions'> {
  permissions: UserPermission[];
}

export interface UserListResult {
  rows: UserDto[];
  total: number;
}

const USER_COLUMNS =
  'id, employee_code, name, email, designation, role, status, created_at, photo_updated_at';

function escapeLike(value: string): string {
  return value.replace(/[%_\\]/g, '\\$&');
}

export async function findUsers(
  db: SupabaseClient,
  filters: {
    role?: Role;
    status?: 'ACTIVE' | 'INACTIVE' | 'REVOKED';
    q?: string;
    page: number;
    pageSize: number;
  },
): Promise<UserListResult> {
  const from = (filters.page - 1) * filters.pageSize;
  const to = from + filters.pageSize - 1;

  let query = db
    .from('employees')
    .select(USER_COLUMNS, { count: 'exact' });

  if (filters.role) {
    query = query.eq('role', filters.role);
  }

  if (filters.status) {
    query = query.eq('status', filters.status);
  }

  if (filters.q) {
    const term = `%${escapeLike(filters.q)}%`;
    query = query.or(
      `name.ilike.${term},email.ilike.${term},employee_code.ilike.${term}`,
    );
  }

  // Main Admin, Sub Admins, Workers; then Emp ID number.
  const { data, error, count } = await applyDefaultEmployeeOrder(query)
    .range(from, to);

  if (error) throw error;

  const employees = (data ?? []) as unknown as UserRow[];
  const ids = employees.map((employee) => employee.id);

  const permissions = ids.length
    ? await findPermissionsForEmployees(db, ids)
    : [];

  const permissionMap = new Map<string, Permission[]>();

  for (const item of permissions) {
    const existing = permissionMap.get(item.employee_id) ?? [];
    existing.push(item.permission);
    permissionMap.set(item.employee_id, existing);
  }

  return {
    rows: employees.map((employee) => ({
      id: employee.id,
      employeeCode: employee.employee_code,
      name: employee.name,
      email: employee.email,
      designation: employee.designation,
      role: employee.role,
      status: employee.status,
      photoUpdatedAt: employee.photo_updated_at ?? null,
      permissions: permissionMap.get(employee.id) ?? [],
    })),
    total: count ?? 0,
  };
}

export async function findUserById(
  db: SupabaseClient,
  employeeId: string,
): Promise<UserRow | null> {
  const { data, error } = await db
    .from('employees')
    .select(USER_COLUMNS)
    .eq('id', employeeId)
    .maybeSingle();

  if (error) throw error;

  return data as unknown as UserRow | null;
}

export async function findPermissionsForEmployees(
  db: SupabaseClient,
  employeeIds: string[],
): Promise<PermissionRow[]> {
  if (employeeIds.length === 0) return [];

  const { data, error } = await db
    .from('employee_permissions')
    .select('employee_id, permission, granted_by, granted_at')
    .in('employee_id', employeeIds);

  if (error) throw error;

  return (data ?? []) as unknown as PermissionRow[];
}

export async function findUserDetailPermissions(
  db: SupabaseClient,
  employeeId: string,
): Promise<UserPermission[]> {
  const permissions = await findPermissionsForEmployees(db, [employeeId]);

  const grantorIds = [
    ...new Set(permissions.map((item) => item.granted_by).filter(Boolean)),
  ];

  let grantors: Array<{ id: string; name: string }> = [];

  if (grantorIds.length > 0) {
    const { data, error } = await db
      .from('employees')
      .select('id, name')
      .in('id', grantorIds);

    if (error) throw error;

    grantors = (data ?? []) as Array<{ id: string; name: string }>;
  }

  const grantorMap = new Map(grantors.map((item) => [item.id, item.name]));

  return permissions.map((item) => ({
    permission: item.permission,
    grantedAt: item.granted_at,
    grantedBy: item.granted_by && grantorMap.has(item.granted_by)
      ? {
          id: item.granted_by,
          name: grantorMap.get(item.granted_by)!,
        }
      : null,
  }));
}

export async function updateEmployeeRole(
  db: SupabaseClient,
  employeeId: string,
  role: Role,
): Promise<void> {
  const { error } = await db
    .from('employees')
    .update({ role })
    .eq('id', employeeId);

  if (error) throw error;
}

export async function insertEmployeePermissions(
  db: SupabaseClient,
  employeeId: string,
  permissions: Permission[],
  grantedBy: string,
): Promise<void> {
  if (permissions.length === 0) return;

  const rows = permissions.map((permission) => ({
    employee_id: employeeId,
    permission,
    granted_by: grantedBy,
  }));

  const { error } = await db
    .from('employee_permissions')
    .insert(rows);

  if (error) throw error;
}

export async function deleteEmployeePermissions(
  db: SupabaseClient,
  employeeId: string,
  permissions?: Permission[],
): Promise<void> {
  let query = db
    .from('employee_permissions')
    .delete()
    .eq('employee_id', employeeId);

  if (permissions && permissions.length > 0) {
    query = query.in('permission', permissions);
  }

  const { error } = await query;

  if (error) throw error;
}

export async function replaceEmployeePermissions(
  db: SupabaseClient,
  employeeId: string,
  removed: Permission[],
  added: Permission[],
  grantedBy: string,
): Promise<void> {
  if (removed.length > 0) {
    await deleteEmployeePermissions(db, employeeId, removed);
  }

  if (added.length > 0) {
    await insertEmployeePermissions(db, employeeId, added, grantedBy);
  }
}

export async function findUserDetail(
  db: SupabaseClient,
  employeeId: string,
): Promise<UserDetailDto | null> {
  const employee = await findUserById(db, employeeId);

  if (!employee) return null;

  const permissions = await findUserDetailPermissions(db, employeeId);

  return {
    id: employee.id,
    employeeCode: employee.employee_code,
    name: employee.name,
    email: employee.email,
    designation: employee.designation,
    role: employee.role,
    status: employee.status,
    photoUpdatedAt: employee.photo_updated_at ?? null,
    permissions,
  };
}
