import type { SupabaseClient } from '@supabase/supabase-js';
import type { Permission, Role } from '../../types/env';
import { PERMISSIONS } from '../../types/env';
import { formatEmployeeCode } from '../../lib/employeeCode';
import { AppError } from '../../lib/errors';
import { applyDefaultEmployeeOrder } from '../../lib/employeeOrder';
import { maskAadhaar } from '../../lib/crypto';
import type { EmployeeListQuery } from './schemas';

export interface EmployeeRow {
  id: string;
  user_id: string;
  employee_code: string;
  sr_no: number;
  name: string;
  aadhaar_enc: string;
  aadhaar_hash: string;
  aadhaar_last4: string;
  email: string;
  designation: string;
  date_of_birth: string;
  date_of_joining: string;
  role: Role;
  status: 'ACTIVE' | 'INACTIVE' | 'REVOKED';
  salary_visible: boolean;
  can_be_assistant: boolean;
  status_reason: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  photo_updated_at: string | null;
}

export interface EmployeeDto {
  id: string;
  srNo: number;
  employeeCode: string;
  name: string;
  aadhaarMasked: string;
  email: string;
  designation: string;
  dateOfBirth: string;
  dateOfJoining: string;
  role: Role;
  status: EmployeeRow['status'];
  salaryVisible: boolean;
  canBeAssistant: boolean;
  photoUpdatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ActorRef {
  id: string;
  name: string;
}

export interface EmployeeDetailDto extends EmployeeDto {
  statusReason: string | null;
  permissions: Permission[];
  createdBy: ActorRef | null;
}

export interface AuditRow {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  actor_id: string;
  old_value: unknown;
  new_value: unknown;
  reason: string | null;
  created_at: string;
}

const EMPLOYEE_COLUMNS =
  'id,user_id,employee_code,sr_no,name,aadhaar_enc,aadhaar_hash,aadhaar_last4,email,designation,date_of_birth,date_of_joining,role,status,salary_visible,can_be_assistant,status_reason,created_by,created_at,updated_at,photo_updated_at';

function escapeIlike(value: string): string {
  return value.replace(/[\\%_,()]/g, '\\$&');
}

export function mapEmployee(row: EmployeeRow): EmployeeDto {
  return {
    id: row.id,
    srNo: row.sr_no,
    employeeCode: row.employee_code,
    name: row.name,
    aadhaarMasked: maskAadhaar(row.aadhaar_last4),
    email: row.email,
    designation: row.designation,
    dateOfBirth: row.date_of_birth,
    dateOfJoining: row.date_of_joining,
    role: row.role,
    status: row.status,
    salaryVisible: row.salary_visible,
    canBeAssistant: row.can_be_assistant ?? true,
    photoUpdatedAt: row.photo_updated_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function findEmployeeById(
  db: SupabaseClient,
  employeeId: string,
): Promise<EmployeeRow> {
  const { data, error } = await db
    .from('employees')
    .select(EMPLOYEE_COLUMNS)
    .eq('id', employeeId)
    .maybeSingle();

  if (error) {
    throw AppError.internal();
  }

  if (!data) {
    throw AppError.notFound('Employee');
  }

  return data as unknown as EmployeeRow;
}

export async function findEmployeeByUserId(
  db: SupabaseClient,
  userId: string,
): Promise<EmployeeRow | null> {
  const { data, error } = await db
    .from('employees')
    .select(EMPLOYEE_COLUMNS)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw AppError.internal();
  }

  return data as unknown as EmployeeRow | null;
}

export async function listEmployees(
  db: SupabaseClient,
  query: EmployeeListQuery,
) {
  const sortParts = query.sort.split(':');
  const sortKey = sortParts[0] ?? 'srNo';
  const sortDescending = sortParts[1] === 'desc';

  const sortColumns: Record<string, string> = {
    name: 'name',
    employeeCode: 'employee_code',
    srNo: 'sr_no',
    dateOfJoining: 'date_of_joining',
    createdAt: 'created_at',
  };

  const sortColumn = sortColumns[sortKey] ?? 'sr_no';
  const from = (query.page - 1) * query.pageSize;
  const to = from + query.pageSize - 1;

  let request = db
    .from('employees')
    .select(EMPLOYEE_COLUMNS, { count: 'exact' });

  if (query.status) {
    request = request.eq('status', query.status);
  }

  if (query.role) {
    request = request.eq('role', query.role);
  }

  if (query.designation) {
    request = request.ilike(
      'designation',
      `%${escapeIlike(query.designation)}%`,
    );
  }

  if (query.q) {
    const pattern = `%${escapeIlike(query.q)}%`;
    const clauses = [
      `name.ilike.${pattern}`,
      `employee_code.ilike.${pattern}`,
      `email.ilike.${pattern}`,
      `designation.ilike.${pattern}`,
    ];

    // "emp5", "EMP-5" or "emp 005" also find EMP-005.
    const empNumber = /^emp[\s-]?0*(\d+)$/i.exec(query.q.trim());

    if (empNumber?.[1]) {
      clauses.push(`employee_code.eq.${formatEmployeeCode(Number(empNumber[1]))}`);
    }

    request = request.or(clauses.join(','));
  }

  // Default: Main Admin, Sub Admins, Workers; then Emp ID number. Any other
  // sort the user picks is used as it is.
  const ordered = sortKey === 'default'
    ? applyDefaultEmployeeOrder(request)
    : request.order(sortColumn, { ascending: !sortDescending });

  const { data, error, count } = await ordered.range(from, to);

  if (error) {
    throw AppError.internal();
  }

  return {
    rows: (data ?? []) as unknown as EmployeeRow[],
    total: count ?? 0,
  };
}

export async function lookupEmployees(
  db: SupabaseClient,
  options: { role?: Role; forAssistant?: boolean } = {},
) {
  let request = db
    .from('employees')
    .select('id,employee_code,name,designation')
    .eq('status', 'ACTIVE');

  if (options.role) {
    request = request.eq('role', options.role);
  }

  // The assistant picker: workers and sub admins whose "can be assistant"
  // switch is on. Main admins never appear.
  if (options.forAssistant) {
    request = request
      .in('role', ['WORKER', 'SUB_ADMIN'])
      .eq('can_be_assistant', true);
  }

  const { data, error } = await applyDefaultEmployeeOrder(request).limit(500);

  if (error) {
    throw AppError.internal();
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    employeeCode: row.employee_code,
    name: row.name,
    designation: row.designation,
  }));
}

export async function findDuplicateEmployee(
  db: SupabaseClient,
  field: 'employee_code' | 'email' | 'aadhaar_hash',
  value: string,
  excludeEmployeeId?: string,
): Promise<boolean> {
  let request = db
    .from('employees')
    .select('id')
    .eq(field, value);

  if (excludeEmployeeId) {
    request = request.neq('id', excludeEmployeeId);
  }

  const { data, error } = await request.limit(1);

  if (error) {
    throw AppError.internal();
  }

  return (data?.length ?? 0) > 0;
}

/** Every employee_code in the table (all statuses), read in pages of 1000. */
export async function listAllEmployeeCodes(
  db: SupabaseClient,
): Promise<string[]> {
  const pageSize = 1000;
  const codes: string[] = [];

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await db
      .from('employees')
      .select('employee_code')
      .order('employee_code', { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) {
      throw AppError.internal();
    }

    const rows = (data ?? []) as Array<{ employee_code: string }>;

    for (const row of rows) {
      codes.push(row.employee_code);
    }

    if (rows.length < pageSize) {
      return codes;
    }
  }
}

export const EMPLOYEE_CODE_TAKEN = 'EMPLOYEE_CODE_TAKEN';

export async function insertEmployee(
  db: SupabaseClient,
  values: {
    user_id: string;
    employee_code: string;
    name: string;
    aadhaar_enc: string;
    aadhaar_hash: string;
    aadhaar_last4: string;
    email: string;
    designation: string;
    date_of_birth: string;
    date_of_joining: string;
    role: 'WORKER';
    status: 'ACTIVE';
    salary_visible: boolean;
    can_be_assistant: boolean;
    created_by: string;
  },
): Promise<EmployeeRow> {
  const { data, error } = await db
    .from('employees')
    .insert(values)
    .select(EMPLOYEE_COLUMNS)
    .single();

  if (error || !data) {
    if (error?.code === '23505') {
      // Lost a race for the same EMP-### number: the caller picks the next free one.
      const text = `${error.message ?? ''} ${error.details ?? ''}`;

      if (text.includes('employee_code')) {
        throw AppError.conflict(
          'That employee ID was just taken.',
          EMPLOYEE_CODE_TAKEN,
        );
      }

      throw AppError.conflict(
        'An employee with these details already exists.',
        'DUPLICATE',
      );
    }

    throw AppError.internal();
  }

  return data as unknown as EmployeeRow;
}

export async function updateEmployee(
  db: SupabaseClient,
  employeeId: string,
  values: Record<string, unknown>,
): Promise<EmployeeRow> {
  const { data, error } = await db
    .from('employees')
    .update(values)
    .eq('id', employeeId)
    .select(EMPLOYEE_COLUMNS)
    .single();

  if (error || !data) {
    if (error?.code === '23505') {
      throw AppError.conflict(
        'An employee with these details already exists.',
        'DUPLICATE',
      );
    }

    throw AppError.internal();
  }

  return data as unknown as EmployeeRow;
}

export async function getEmployeePermissions(
  db: SupabaseClient,
  employeeId: string,
  role: Role,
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
    .filter((permission): permission is Permission =>
      allowed.has(permission),
    );
}

export async function getActor(
  db: SupabaseClient,
  actorId: string | null,
): Promise<ActorRef | null> {
  if (!actorId) {
    return null;
  }

  const { data, error } = await db
    .from('employees')
    .select('id,name')
    .eq('id', actorId)
    .maybeSingle();

  if (error) {
    throw AppError.internal();
  }

  return data ? { id: data.id, name: data.name } : null;
}

export async function getEmployeeDetail(
  db: SupabaseClient,
  employeeId: string,
): Promise<EmployeeDetailDto> {
  const employee = await findEmployeeById(db, employeeId);

  const [permissions, createdBy] = await Promise.all([
    getEmployeePermissions(db, employeeId, employee.role),
    getActor(db, employee.created_by),
  ]);

  return {
    ...mapEmployee(employee),
    statusReason: employee.status_reason,
    permissions,
    createdBy,
  };
}

export function mapAuditItem(
  row: AuditRow,
  actor: ActorRef | null,
) {
  return {
    id: row.id,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    summary: row.summary,
    actor,
    oldValue: row.old_value,
    newValue: row.new_value,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

export async function listEmployeeHistory(
  db: SupabaseClient,
  employeeId: string,
  page: number,
  pageSize: number,
) {
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data, error, count } = await db
    .from('audit_logs')
    .select(
      'id,action,entity_type,entity_id,summary,actor_id,old_value,new_value,reason,created_at',
      { count: 'exact' },
    )
    .eq('entity_type', 'EMPLOYEE')
    .eq('entity_id', employeeId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    throw AppError.internal();
  }

  const rows = (data ?? []) as unknown as AuditRow[];
  const actorIds = [
    ...new Set(rows.map((row) => row.actor_id).filter(Boolean)),
  ];

  const actorsById = new Map<string, ActorRef>();

  if (actorIds.length > 0) {
    const { data: actors, error: actorError } = await db
      .from('employees')
      .select('id,name')
      .in('id', actorIds);

    if (actorError) {
      throw AppError.internal();
    }

    for (const actor of actors ?? []) {
      actorsById.set(actor.id, {
        id: actor.id,
        name: actor.name,
      });
    }
  }

  return {
    rows: rows.map((row) =>
      mapAuditItem(row, actorsById.get(row.actor_id) ?? null),
    ),
    total: count ?? 0,
  };
}