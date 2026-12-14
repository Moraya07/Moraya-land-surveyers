import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthContext, Env } from '../../types/env';
import { getAdminClient } from '../../lib/supabase';
import { runBulk, type BulkResult } from '../../lib/bulk';
import { AppError } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import { nextEmployeeCode } from '../../lib/employeeCode';
import { joiningUpdateError } from '../../lib/joiningDate';
import {
  encryptAadhaar,
  decryptAadhaar,
  hashAadhaar,
  last4Of,
} from '../../lib/crypto';
import {
  assertCanManageEmployee,
  assertNotSelf,
  assertTargetNotMainAdmin,
} from '../../middleware/rbac';
import {
  findEmployeeById,
  findDuplicateEmployee,
  insertEmployee,
  listAllEmployeeCodes,
  EMPLOYEE_CODE_TAKEN,
  updateEmployee,
  getEmployeeDetail,
  listEmployees,
  lookupEmployees,
  listEmployeeHistory,
  mapEmployee,
} from './repo';
import { closeSalaryMonths, restartSalaryMonths } from '../salary/fixedSalary';
import type {
  CreateEmployeeInput,
  EmployeeListQuery,
  UpdateEmployeeInput,
} from './schemas';

function duplicateError(
  field: string,
  message: string,
): AppError {
  return new AppError(
    'DUPLICATE',
    409,
    message,
    { [field]: [message] },
  );
}

async function assertNoDuplicates(
  db: SupabaseClient,
  values: {
    email?: string;
    aadhaarHash?: string;
  },
  excludeEmployeeId?: string,
): Promise<void> {
  const checks = await Promise.all([
    values.email
      ? findDuplicateEmployee(
          db,
          'email',
          values.email,
          excludeEmployeeId,
        )
      : Promise.resolve(false),
    values.aadhaarHash
      ? findDuplicateEmployee(
          db,
          'aadhaar_hash',
          values.aadhaarHash,
          excludeEmployeeId,
        )
      : Promise.resolve(false),
  ]);

  if (checks[0]) {
    throw duplicateError(
      'email',
      'An employee with this email already exists.',
    );
  }

  if (checks[1]) {
    throw duplicateError(
      'aadhaar',
      'An employee with this Aadhaar already exists.',
    );
  }
}

export async function getEmployees(
  db: SupabaseClient,
  query: EmployeeListQuery,
) {
  const result = await listEmployees(db, query);

  return {
    rows: result.rows.map(mapEmployee),
    total: result.total,
  };
}

export async function getEmployeeLookup(
  db: SupabaseClient,
  role?: 'MAIN_ADMIN' | 'SUB_ADMIN' | 'WORKER',
  forAssistant = false,
) {
  return lookupEmployees(db, {
    ...(role ? { role } : {}),
    ...(forAssistant ? { forAssistant: true } : {}),
  });
}

export async function getEmployee(
  db: SupabaseClient,
  auth: AuthContext,
  employeeId: string,
) {
  const employee = await findEmployeeById(db, employeeId);
  assertCanManageEmployee(auth, { role: employee.role });

  return getEmployeeDetail(db, employeeId);
}

const MAX_CODE_ATTEMPTS = 10;

/**
 * Employee ID is made here, never taken from the client: the lowest unused
 * EMP-### number. Safe for parallel creates: the database has a UNIQUE
 * constraint on employee_code, so if two requests pick the same number only one
 * insert wins; the other one re-reads the codes and takes the next free number.
 */
export async function insertWithNextCode(
  db: SupabaseClient,
  values: Omit<Parameters<typeof insertEmployee>[1], 'employee_code'>,
) {
  for (let attempt = 1; attempt <= MAX_CODE_ATTEMPTS; attempt += 1) {
    const employeeCode = nextEmployeeCode(await listAllEmployeeCodes(db));

    try {
      return await insertEmployee(db, { ...values, employee_code: employeeCode });
    } catch (error) {
      const taken = error instanceof AppError && error.code === EMPLOYEE_CODE_TAKEN;

      if (!taken || attempt === MAX_CODE_ATTEMPTS) {
        if (taken) {
          throw AppError.conflict(
            'Could not create a new employee ID. Please try again.',
            'EMPLOYEE_CODE_BUSY',
          );
        }

        throw error;
      }

      // Another request took this number first: loop and pick the next free one.
    }
  }

  throw AppError.internal();
}

export async function createEmployee(
  env: Env,
  db: SupabaseClient,
  auth: AuthContext,
  input: CreateEmployeeInput,
) {
  const aadhaarHash = await hashAadhaar(env, input.aadhaar);

  await assertNoDuplicates(db, {
    email: input.email,
    aadhaarHash,
  });

  const admin = getAdminClient(env);

  const { data: authData, error: authError } =
    await admin.auth.admin.createUser({
      email: input.email,
      password: input.initialPassword,
      email_confirm: true,
    });

  if (authError || !authData.user) {
    if (authError?.code === 'email_exists') {
      throw duplicateError(
        'email',
        'An employee with this email already exists.',
      );
    }

    throw AppError.internal();
  }

  const userId = authData.user.id;

  let encryptedAadhaar: string;

  try {
    encryptedAadhaar = await encryptAadhaar(env, input.aadhaar);
  } catch (error) {
    await admin.auth.admin.deleteUser(userId);
    throw error;
  }

  let employee;

  try {
    employee = await insertWithNextCode(db, {
      user_id: userId,
      name: input.name,
      aadhaar_enc: encryptedAadhaar,
      aadhaar_hash: aadhaarHash,
      aadhaar_last4: last4Of(input.aadhaar),
      email: input.email,
      designation: input.designation,
      date_of_birth: input.dateOfBirth,
      date_of_joining: input.dateOfJoining,
      role: 'WORKER',
      status: 'ACTIVE',
      salary_visible: input.salaryVisible,
      can_be_assistant: input.canBeAssistant,
      created_by: auth.employeeId,
    });
  } catch (error) {
    await admin.auth.admin.deleteUser(userId);
    throw error;
  }

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'EMPLOYEE_CREATED',
    entityType: 'EMPLOYEE',
    entityId: employee.id,
    summary: `${auth.name} created employee ${employee.employee_code}`,
    newValue: {
      employeeCode: employee.employee_code,
      name: employee.name,
      email: employee.email,
      designation: employee.designation,
      dateOfBirth: employee.date_of_birth,
      dateOfJoining: employee.date_of_joining,
      role: employee.role,
      status: employee.status,
      salaryVisible: employee.salary_visible,
      canBeAssistant: employee.can_be_assistant,
    },
  });

  return getEmployeeDetail(db, employee.id);
}

export async function editEmployee(
  env: Env,
  db: SupabaseClient,
  auth: AuthContext,
  employeeId: string,
  input: UpdateEmployeeInput,
) {
  const existing = await findEmployeeById(db, employeeId);

  assertCanManageEmployee(auth, { role: existing.role });

  const joiningError = joiningUpdateError(input, {
    dateOfBirth: existing.date_of_birth,
    dateOfJoining: existing.date_of_joining,
  });

  if (joiningError) {
    throw AppError.validation({ dateOfJoining: [joiningError] });
  }

  const aadhaarHash = input.aadhaar !== undefined
    ? await hashAadhaar(env, input.aadhaar)
    : undefined;

  await assertNoDuplicates(
    db,
    {
      email: input.email,
      aadhaarHash,
    },
    employeeId,
  );

  const oldValue: Record<string, unknown> = {};
  const newValue: Record<string, unknown> = {};
  const updateValues: Record<string, unknown> = {};

  const fieldMap: Array<{
    inputKey: keyof UpdateEmployeeInput;
    column: string;
    auditKey: string;
  }> = [
    { inputKey: 'name', column: 'name', auditKey: 'name' },
    {
      inputKey: 'designation',
      column: 'designation',
      auditKey: 'designation',
    },
    {
      inputKey: 'dateOfBirth',
      column: 'date_of_birth',
      auditKey: 'dateOfBirth',
    },
    {
      inputKey: 'dateOfJoining',
      column: 'date_of_joining',
      auditKey: 'dateOfJoining',
    },
    { inputKey: 'email', column: 'email', auditKey: 'email' },
    {
      inputKey: 'salaryVisible',
      column: 'salary_visible',
      auditKey: 'salaryVisible',
    },
    {
      inputKey: 'canBeAssistant',
      column: 'can_be_assistant',
      auditKey: 'canBeAssistant',
    },
  ];

  const existingValues: Record<string, unknown> = {
    name: existing.name,
    designation: existing.designation,
    dateOfBirth: existing.date_of_birth,
    dateOfJoining: existing.date_of_joining,
    email: existing.email,
    salaryVisible: existing.salary_visible,
    canBeAssistant: existing.can_be_assistant,
  };

  for (const field of fieldMap) {
    const value = input[field.inputKey];

    if (
      value !== undefined &&
      value !== existingValues[field.auditKey]
    ) {
      updateValues[field.column] = value;
      oldValue[field.auditKey] = existingValues[field.auditKey];
      newValue[field.auditKey] = value;
    }
  }

  if (input.aadhaar !== undefined) {
    updateValues.aadhaar_enc = await encryptAadhaar(env, input.aadhaar);
    updateValues.aadhaar_hash = aadhaarHash;
    updateValues.aadhaar_last4 = last4Of(input.aadhaar);
  }

  if (Object.keys(updateValues).length === 0) {
    return getEmployeeDetail(db, employeeId);
  }

  const admin = getAdminClient(env);
  const emailChanged =
    input.email !== undefined && input.email !== existing.email;

  if (emailChanged && input.email !== undefined) {
    const { error } = await admin.auth.admin.updateUserById(
      existing.user_id,
      { email: input.email, email_confirm: true },
    );

    if (error) {
      throw AppError.internal();
    }
  }

  let updated;

  try {
    updated = await updateEmployee(db, employeeId, updateValues);
  } catch (error) {
    if (emailChanged) {
      await admin.auth.admin.updateUserById(existing.user_id, {
        email: existing.email,
        email_confirm: true,
      });
    }

    throw error;
  }

  const summary = input.aadhaar !== undefined
    ? `${auth.name} updated employee ${existing.employee_code} and updated Aadhaar`
    : `${auth.name} updated employee ${existing.employee_code}`;

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'EMPLOYEE_UPDATED',
    entityType: 'EMPLOYEE',
    entityId: employeeId,
    summary,
    oldValue,
    newValue,
  });

  return getEmployeeDetail(db, updated.id);
}

type EmployeeStatusAction = 'deactivate' | 'reactivate' | 'revoke';

export async function changeEmployeeStatus(
  env: Env,
  db: SupabaseClient,
  auth: AuthContext,
  employeeId: string,
  action: EmployeeStatusAction,
  reason?: string,
) {
  const employee = await findEmployeeById(db, employeeId);

  assertCanManageEmployee(auth, { role: employee.role });
  assertNotSelf(auth, employeeId);
  assertTargetNotMainAdmin({ role: employee.role }, action);

  if (action === 'deactivate' && employee.status !== 'ACTIVE') {
    throw AppError.conflict(
      'Only active employees can be deactivated.',
      'INVALID_STATE',
    );
  }

  if (
    action === 'revoke' &&
    employee.status !== 'ACTIVE' &&
    employee.status !== 'INACTIVE'
  ) {
    throw AppError.conflict(
      'Only active or inactive employees can be revoked.',
      'INVALID_STATE',
    );
  }

  if (action === 'reactivate') {
    if (employee.status === 'REVOKED' && auth.role !== 'MAIN_ADMIN') {
      throw AppError.forbidden(
        'Only the Main Admin can reactivate a revoked employee.',
      );
    }

    if (
      employee.status !== 'INACTIVE' &&
      employee.status !== 'REVOKED'
    ) {
      throw AppError.conflict(
        'Only inactive or revoked employees can be reactivated.',
        'INVALID_STATE',
      );
    }
  }

  const nextStatus = action === 'deactivate'
    ? 'INACTIVE'
    : action === 'revoke'
      ? 'REVOKED'
      : 'ACTIVE';

  // Salary months earned while active are created before the status changes.
  if (employee.status === 'ACTIVE') {
    await closeSalaryMonths(db, employeeId);
  }

  const admin = getAdminClient(env);
  const banDuration = action === 'reactivate' ? 'none' : '876000h';

  const { error: authError } = await admin.auth.admin.updateUserById(
    employee.user_id,
    { ban_duration: banDuration },
  );

  if (authError) {
    throw AppError.internal();
  }

  let updated;

  try {
    updated = await updateEmployee(db, employeeId, {
      status: nextStatus,
      status_reason: reason ?? null,
    });
  } catch (error) {
    await admin.auth.admin.updateUserById(employee.user_id, {
      ban_duration: employee.status === 'ACTIVE' ? 'none' : '876000h',
    });

    throw error;
  }

  if (action === 'reactivate') {
    await restartSalaryMonths(db, employeeId);
  }

  const actionMap = {
    deactivate: 'EMPLOYEE_DEACTIVATED',
    reactivate: 'EMPLOYEE_REACTIVATED',
    revoke: 'EMPLOYEE_REVOKED',
  } as const;

  const verbMap = {
    deactivate: 'deactivated',
    reactivate: 'reactivated',
    revoke: 'revoked',
  } as const;

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: actionMap[action],
    entityType: 'EMPLOYEE',
    entityId: employeeId,
    summary: `${auth.name} ${verbMap[action]} employee ${employee.employee_code}`,
    oldValue: {
      status: employee.status,
      statusReason: employee.status_reason,
    },
    newValue: {
      status: updated.status,
      statusReason: updated.status_reason,
    },
    reason: reason ?? null,
  });

  return getEmployeeDetail(db, employeeId);
}

/**
 * Activates or deactivates many employees. Each one goes through
 * changeEmployeeStatus, so every rule (not yourself, not the main admin, only
 * active ones can be deactivated, only the main admin can reactivate a revoked
 * one) and the audit entry (one per employee) are the same as for a single
 * change. One failure does not stop the rest.
 */
export async function bulkChangeEmployeeStatus(
  env: Env,
  db: SupabaseClient,
  auth: AuthContext,
  ids: string[],
  action: 'DEACTIVATE' | 'REACTIVATE',
  reason: string | null,
): Promise<BulkResult> {
  const single = action === 'DEACTIVATE' ? 'deactivate' : 'reactivate';

  return runBulk(ids, (id) =>
    changeEmployeeStatus(env, db, auth, id, single, reason ?? undefined),
  );
}

export async function resetEmployeePassword(
  env: Env,
  db: SupabaseClient,
  auth: AuthContext,
  employeeId: string,
  newPassword: string,
): Promise<{ message: string }> {
  const employee = await findEmployeeById(db, employeeId);
  assertCanManageEmployee(auth, { role: employee.role });

  const admin = getAdminClient(env);

  const { error } = await admin.auth.admin.updateUserById(
    employee.user_id,
    { password: newPassword },
  );

  if (error) {
    throw AppError.internal();
  }

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'PASSWORD_RESET',
    entityType: 'EMPLOYEE',
    entityId: employeeId,
    summary: `${auth.name} reset password for employee ${employee.employee_code}`,
  });

  return { message: 'Password reset successfully.' };
}

export async function getEmployeeAuditHistory(
  db: SupabaseClient,
  auth: AuthContext,
  employeeId: string,
  page: number,
  pageSize: number,
) {
  const employee = await findEmployeeById(db, employeeId);
  assertCanManageEmployee(auth, { role: employee.role });

  return listEmployeeHistory(db, employeeId, page, pageSize);
}

export async function revealEmployeeAadhaar(
  env: Env,
  db: SupabaseClient,
  auth: AuthContext,
  employeeId: string,
) {
  const employee = await findEmployeeById(db, employeeId);
  const aadhaar = await decryptAadhaar(env, employee.aadhaar_enc);

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'AADHAAR_VIEWED',
    entityType: 'EMPLOYEE',
    entityId: employeeId,
    summary: `${auth.name} viewed Aadhaar for employee ${employee.employee_code}`,
  });

  return {
    aadhaar,
    formatted: `${aadhaar.slice(0, 4)} ${aadhaar.slice(4, 8)} ${aadhaar.slice(8, 12)}`,
  };
}