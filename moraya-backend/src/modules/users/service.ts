
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthContext, Permission } from '../../types/env';
import { AppError, fromSupabaseError } from '../../lib/errors';
import { writeAudit, formatAuditSummary } from '../../lib/audit';
import { assertNotSelf, assertTargetNotMainAdmin } from '../../middleware/rbac';

import type {
  PromoteUserInput,
  UserListQuery,
  UpdateUserPermissionsInput,
} from './schemas';

import {
  findUsers,
  findUserById,
  findUserDetail,
  findPermissionsForEmployees,
  updateEmployeeRole,
  insertEmployeePermissions,
  deleteEmployeePermissions,
  replaceEmployeePermissions,
} from './repo';

async function getTarget(
  db: SupabaseClient,
  employeeId: string,
) {
  const target = await findUserById(db, employeeId);

  if (!target) {
    throw AppError.notFound('User');
  }

  assertTargetNotMainAdmin(target, 'modified');

  return target;
}

function uniquePermissions(permissions: Permission[]): Permission[] {
  return [...new Set(permissions)];
}

async function getCurrentPermissionKeys(
  db: SupabaseClient,
  employeeId: string,
): Promise<Permission[]> {
  const rows = await findPermissionsForEmployees(db, [employeeId]);
  return rows.map((row) => row.permission);
}

async function getDetailOrThrow(
  db: SupabaseClient,
  employeeId: string,
) {
  const detail = await findUserDetail(db, employeeId);

  if (!detail) {
    throw AppError.notFound('User');
  }

  return detail;
}

export async function listUsers(
  db: SupabaseClient,
  query: UserListQuery,
) {
  return findUsers(db, query);
}

export async function getUser(
  db: SupabaseClient,
  employeeId: string,
) {
  return getDetailOrThrow(db, employeeId);
}

export async function promoteUser(
  db: SupabaseClient,
  auth: AuthContext,
  employeeId: string,
  input: PromoteUserInput,
) {
  assertNotSelf(auth, employeeId);

  const target = await getTarget(db, employeeId);

  if (target.status !== 'ACTIVE' || target.role !== 'WORKER') {
    throw AppError.conflict(
      'Only active workers can be promoted.',
      'INVALID_STATE',
    );
  }

  const permissions = uniquePermissions(input.permissions);

  if (permissions.length === 0) {
    throw AppError.validation({
      permissions: ['At least one permission is required.'],
    });
  }

  try {
    await updateEmployeeRole(db, employeeId, 'SUB_ADMIN');

    await insertEmployeePermissions(
      db,
      employeeId,
      permissions,
      auth.employeeId,
    );

    const detail = await getDetailOrThrow(db, employeeId);

    await writeAudit(db, {
      actorId: auth.employeeId,
      action: 'SUBADMIN_PROMOTED',
      entityType: 'USER',
      entityId: employeeId,
      summary: formatAuditSummary({
        actorName: auth.name,
        verb: 'promoted',
        target: `${target.name} to Sub-Admin`,
      }),
      newValue: {
        role: 'SUB_ADMIN',
        permissions,
      },
      reason: input.reason ?? null,
    });

    return detail;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw fromSupabaseError(error as { message: string; code?: string });
  }
}

export async function revokeSubAdmin(
  db: SupabaseClient,
  auth: AuthContext,
  employeeId: string,
  reason: string,
) {
  assertNotSelf(auth, employeeId);

  const target = await getTarget(db, employeeId);

  if (target.role !== 'SUB_ADMIN') {
    throw AppError.conflict(
      'Only Sub-Admin accounts can be revoked.',
      'INVALID_STATE',
    );
  }

  try {
    const oldPermissions = await getCurrentPermissionKeys(db, employeeId);

    await updateEmployeeRole(db, employeeId, 'WORKER');
    await deleteEmployeePermissions(db, employeeId);

    const detail = await getDetailOrThrow(db, employeeId);

    await writeAudit(db, {
      actorId: auth.employeeId,
      action: 'SUBADMIN_REVOKED',
      entityType: 'USER',
      entityId: employeeId,
      summary: formatAuditSummary({
        actorName: auth.name,
        verb: 'revoked Sub-Admin access from',
        target: target.name,
      }),
      oldValue: {
        role: 'SUB_ADMIN',
        permissions: oldPermissions,
      },
      newValue: {
        role: 'WORKER',
        permissions: [],
      },
      reason,
    });

    return detail;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw fromSupabaseError(error as { message: string; code?: string });
  }
}

export async function updateUserPermissions(
  db: SupabaseClient,
  auth: AuthContext,
  employeeId: string,
  input: UpdateUserPermissionsInput,
) {
  assertNotSelf(auth, employeeId);

  const target = await getTarget(db, employeeId);

  if (target.role !== 'SUB_ADMIN') {
    throw AppError.conflict(
      'Permissions can only be changed for Sub-Admin accounts.',
      'INVALID_STATE',
    );
  }

  const oldPermissions = await getCurrentPermissionKeys(db, employeeId);
  const newPermissions = uniquePermissions(input.permissions);

  const oldSet = new Set(oldPermissions);
  const newSet = new Set(newPermissions);

  const removed = oldPermissions.filter((permission) => !newSet.has(permission));
  const added = newPermissions.filter((permission) => !oldSet.has(permission));

  try {
    await replaceEmployeePermissions(
      db,
      employeeId,
      removed,
      added,
      auth.employeeId,
    );

    const detail = await getDetailOrThrow(db, employeeId);

    await writeAudit(db, {
      actorId: auth.employeeId,
      action: 'PERMISSIONS_CHANGED',
      entityType: 'USER',
      entityId: employeeId,
      summary: formatAuditSummary({
        actorName: auth.name,
        verb: 'changed permissions for',
        target: target.name,
      }),
      oldValue: oldPermissions,
      newValue: newPermissions,
      reason: input.reason,
    });

    return detail;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw fromSupabaseError(error as { message: string; code?: string });
  }
}
