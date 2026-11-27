
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthContext, SalaryStatus } from '../../types/env';
import { AppError } from '../../lib/errors';
import { writeAudit, formatAuditSummary } from '../../lib/audit';
import { todayIST } from '../../lib/dates';
import type {
  CreateSalaryBody,
  SalaryListQuery,
  UpdateSalaryBody,
} from './schemas';
import {
  cancelSalaryRow,
  findActiveSalaryRecord,
  getEmployeeForSalary,
  getSalaryAuditRows,
  getSalaryRowById,
  insertSalaryRow,
  listSalaryRows,
  toSalaryDto,
  updateSalaryRow,
  type SalaryAuditItem,
  type SalaryDto,
  type SalaryListResult,
} from './repo';

export function normalizeSalaryAmounts(
  input: {
    status: SalaryStatus;
    amountPaise: number;
    paidAmountPaise?: number | null;
    creditedDate?: string | null;
  },
  now: Date = new Date(),
): {
  paidAmountPaise: number;
  creditedDate: string | null;
} {
  if (input.status === 'CANCELLED') {
    throw AppError.validation({
      status: ['Use the cancel action instead.'],
    });
  }

  if (input.status === 'PENDING') {
    return {
      paidAmountPaise: 0,
      creditedDate: null,
    };
  }

  const paidAmountPaise =
    input.status === 'PAID'
      ? input.amountPaise
      : input.paidAmountPaise ?? 0;

  if (
    input.status === 'PARTIALLY_PAID' &&
    (paidAmountPaise <= 0 || paidAmountPaise >= input.amountPaise)
  ) {
    throw AppError.validation({
      paidAmountPaise: [
        'Paid amount must be greater than 0 and less than the salary amount.',
      ],
    });
  }

  if (
    input.status === 'PAID' &&
    input.amountPaise <= 0
  ) {
    throw AppError.validation({
      paidAmountPaise: ['Paid amount must be greater than 0.'],
    });
  }

  const creditedDate = input.creditedDate ?? null;

  if (!creditedDate) {
    throw AppError.validation({
      creditedDate: [
        'Credited date is required when salary is paid.',
      ],
    });
  }

  if (creditedDate > todayIST(now)) {
    throw AppError.validation({
      creditedDate: [
        'Credited date cannot be in the future.',
      ],
    });
  }

  return {
    paidAmountPaise,
    creditedDate,
  };
}

function assertSalaryPeriodAllowed(
  periodMonth: string,
  now: Date = new Date(),
): void {
  const currentMonth = todayIST(now).slice(0, 7);

  if (periodMonth > currentMonth) {
    throw AppError.validation({
      periodMonth: [
        'Salary period cannot be later than the current IST month.',
      ],
    });
  }
}

export interface SalaryDetail extends SalaryDto {
  history: SalaryAuditItem[];
}

export async function getSalaries(
  db: SupabaseClient,
  query: SalaryListQuery,
): Promise<SalaryListResult> {
  return listSalaryRows(db, query);
}

export async function getSalary(
  db: SupabaseClient,
  id: string,
): Promise<SalaryDetail> {
  const salary = await getSalaryRowById(db, id);

  if (!salary) {
    throw AppError.notFound('Salary');
  }

  const history = await getSalaryAuditRows(db, id);

  return {
    ...toSalaryDto(salary),
    history,
  };
}

export async function createSalary(
  db: SupabaseClient,
  auth: AuthContext,
  input: CreateSalaryBody,
): Promise<SalaryDto> {
  assertSalaryPeriodAllowed(input.periodMonth);

  const employee = await getEmployeeForSalary(
    db,
    input.employeeId,
  );

  if (!employee) {
    throw AppError.notFound('Employee');
  }

  const normalized = normalizeSalaryAmounts({
    status: input.status,
    amountPaise: input.amountPaise,
    paidAmountPaise: input.paidAmountPaise,
    creditedDate: input.creditedDate,
  });

  const duplicate = await findActiveSalaryRecord(
    db,
    input.employeeId,
    input.periodMonth,
  );

  if (duplicate) {
    throw new AppError(
      'DUPLICATE',
      409,
      'A salary record for this month already exists.',
      {
        periodMonth: [
          'A salary record for this month already exists.',
        ],
      },
    );
  }

  const salary = await insertSalaryRow(db, {
    employeeId: input.employeeId,
    periodMonth: input.periodMonth,
    amountPaise: input.amountPaise,
    paidAmountPaise: normalized.paidAmountPaise,
    creditedDate: normalized.creditedDate,
    status: input.status,
    remarks: input.remarks ?? null,
    createdBy: auth.employeeId,
  });

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'SALARY_CREATED',
    entityType: 'SALARY',
    entityId: salary.id,
    summary: formatAuditSummary({
      actorName: auth.name,
      verb: 'created salary record for',
      target: `${salary.employee.name} (${salary.periodMonth})`,
    }),
    newValue: {
      employeeId: salary.employee.id,
      periodMonth: salary.periodMonth,
      amountPaise: salary.amountPaise,
      paidAmountPaise: salary.paidAmountPaise,
      creditedDate: salary.creditedDate,
      status: salary.status,
    },
  });

  return toSalaryDto(salary);
}

export async function updateSalary(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
  input: UpdateSalaryBody,
): Promise<SalaryDto> {
  const existing = await getSalaryRowById(db, id);

  if (!existing) {
    throw AppError.notFound('Salary');
  }

  if (existing.status === 'CANCELLED') {
    throw AppError.conflict(
      'Cancelled salary records cannot be changed.',
      'LOCKED',
    );
  }

  const amountPaise =
    input.amountPaise ?? existing.amountPaise;
  const status = input.status ?? existing.status;

  const paidInput =
    input.paidAmountPaise !== undefined
      ? input.paidAmountPaise
      : existing.paidAmountPaise;

  const creditedInput =
    input.creditedDate !== undefined
      ? input.creditedDate
      : existing.creditedDate;

  const normalized = normalizeSalaryAmounts({
    status,
    amountPaise,
    paidAmountPaise: paidInput,
    creditedDate: creditedInput,
  });

  const financialFieldsChanged =
    amountPaise !== existing.amountPaise ||
    normalized.paidAmountPaise !== existing.paidAmountPaise ||
    status !== existing.status;

  if (financialFieldsChanged && !input.reason) {
    throw AppError.validation({
      reason: [
        'A reason is required when changing salary amount, paid amount or status.',
      ],
    });
  }

  const remarks =
    input.remarks !== undefined
      ? input.remarks
      : existing.remarks;

  const updated = await updateSalaryRow(db, id, {
    amountPaise,
    paidAmountPaise: normalized.paidAmountPaise,
    creditedDate: normalized.creditedDate,
    status,
    remarks,
  });

  if (!updated) {
    const current = await getSalaryRowById(db, id);

    if (!current) {
      throw AppError.notFound('Salary');
    }

    throw AppError.conflict(
      'Cancelled salary records cannot be changed.',
      'LOCKED',
    );
  }

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'SALARY_UPDATED',
    entityType: 'SALARY',
    entityId: id,
    summary: formatAuditSummary({
      actorName: auth.name,
      verb: 'updated salary record for',
      target: `${updated.employee.name} (${updated.periodMonth})`,
    }),
    oldValue: {
      amountPaise: existing.amountPaise,
      paidAmountPaise: existing.paidAmountPaise,
      creditedDate: existing.creditedDate,
      status: existing.status,
      remarks: existing.remarks,
    },
    newValue: {
      amountPaise: updated.amountPaise,
      paidAmountPaise: updated.paidAmountPaise,
      creditedDate: updated.creditedDate,
      status: updated.status,
      remarks: updated.remarks,
    },
    reason: input.reason ?? null,
  });

  return toSalaryDto(updated);
}

export async function cancelSalary(
  db: SupabaseClient,
  auth: AuthContext,
  id: string,
  reason: string,
): Promise<SalaryDto> {
  const existing = await getSalaryRowById(db, id);

  if (!existing) {
    throw AppError.notFound('Salary');
  }

  if (existing.status === 'CANCELLED') {
    throw AppError.conflict(
      'This salary record has already been cancelled.',
      'INVALID_STATE',
    );
  }

  const cancelled = await cancelSalaryRow(db, id, reason);

  if (!cancelled) {
    const current = await getSalaryRowById(db, id);

    if (!current) {
      throw AppError.notFound('Salary');
    }

    throw AppError.conflict(
      'This salary record has already been cancelled.',
      'INVALID_STATE',
    );
  }

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'SALARY_CANCELLED',
    entityType: 'SALARY',
    entityId: id,
    summary: formatAuditSummary({
      actorName: auth.name,
      verb: 'cancelled salary record for',
      target: `${cancelled.employee.name} (${cancelled.periodMonth})`,
    }),
    oldValue: {
      amountPaise: existing.amountPaise,
      paidAmountPaise: existing.paidAmountPaise,
      status: existing.status,
    },
    newValue: {
      amountPaise: cancelled.amountPaise,
      paidAmountPaise: cancelled.paidAmountPaise,
      status: cancelled.status,
    },
    reason,
  });

  return toSalaryDto(cancelled);
}
