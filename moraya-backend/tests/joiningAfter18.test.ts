import { describe, expect, it } from 'vitest';

import {
  eighteenthBirthday,
  joiningUpdateError,
  JOINING_AFTER_18_MESSAGE,
} from '../src/lib/joiningDate';
import {
  createEmployeeSchema,
  updateEmployeeSchema,
} from '../src/modules/employees/schemas';
import { editEmployee } from '../src/modules/employees/service';
import type { AuthContext, Env } from '../src/types/env';

import { createFakeDb } from './helpers/fakeDb';

function createBody(dateOfBirth: string, dateOfJoining: string) {
  return {
    name: 'Test Worker',
    aadhaar: '234567890123',
    email: 'worker@example.com',
    designation: 'Surveyor',
    dateOfBirth,
    dateOfJoining,
    initialPassword: 'abcdefg1',
  };
}

function joiningMessages(result: ReturnType<typeof createEmployeeSchema.safeParse>) {
  if (result.success) return [];

  return result.error.issues
    .filter((issue) => issue.path[0] === 'dateOfJoining')
    .map((issue) => issue.message);
}

describe('eighteenthBirthday', () => {
  it('adds 18 years', () => {
    expect(eighteenthBirthday('2000-05-10')).toBe('2018-05-10');
  });

  it('uses 1 March for a 29 February birth (18th year is never a leap year)', () => {
    expect(eighteenthBirthday('2004-02-29')).toBe('2022-03-01');
    expect(eighteenthBirthday('2000-02-29')).toBe('2018-03-01');
  });

  it('returns null for an invalid date', () => {
    expect(eighteenthBirthday('2001-02-30')).toBeNull();
    expect(eighteenthBirthday('nonsense')).toBeNull();
  });
});

describe('create employee: joining date vs 18th birthday', () => {
  it('allows joining exactly on the 18th birthday', () => {
    expect(createEmployeeSchema.safeParse(createBody('2000-05-10', '2018-05-10')).success).toBe(true);
  });

  it('rejects joining one day before the 18th birthday', () => {
    const result = createEmployeeSchema.safeParse(createBody('2000-05-10', '2018-05-09'));

    expect(result.success).toBe(false);
    expect(joiningMessages(result)).toEqual([JOINING_AFTER_18_MESSAGE]);
  });

  it('allows a later joining date', () => {
    expect(createEmployeeSchema.safeParse(createBody('2000-05-10', '2024-01-15')).success).toBe(true);
  });

  it('still rejects a future joining date', () => {
    const result = createEmployeeSchema.safeParse(createBody('2000-05-10', '2999-01-01'));

    expect(result.success).toBe(false);
    expect(joiningMessages(result)).toEqual(['Date of joining cannot be in the future.']);
  });

  it('leap-day birth: first joining day is 1 March of the 18th year', () => {
    expect(createEmployeeSchema.safeParse(createBody('2004-02-29', '2022-03-01')).success).toBe(true);
    expect(createEmployeeSchema.safeParse(createBody('2004-02-29', '2022-02-28')).success).toBe(false);
  });

  it('does not add a second message when the dates are invalid', () => {
    const result = createEmployeeSchema.safeParse(createBody('2000-05-10', '2018-13-45'));

    expect(result.success).toBe(false);
    expect(joiningMessages(result)).not.toContain(JOINING_AFTER_18_MESSAGE);
  });
});

describe('update employee: schema (both dates sent)', () => {
  it('rejects when both are sent and joining is too early', () => {
    const result = updateEmployeeSchema.safeParse({
      dateOfBirth: '2000-05-10',
      dateOfJoining: '2018-05-09',
    });

    expect(result.success).toBe(false);
  });

  it('allows both on the 18th birthday', () => {
    expect(updateEmployeeSchema.safeParse({
      dateOfBirth: '2000-05-10',
      dateOfJoining: '2018-05-10',
    }).success).toBe(true);
  });

  it('allows one date alone (the service compares it with the stored one)', () => {
    expect(updateEmployeeSchema.safeParse({ dateOfJoining: '2018-05-09' }).success).toBe(true);
    expect(updateEmployeeSchema.safeParse({ dateOfBirth: '2000-05-10' }).success).toBe(true);
  });
});

describe('update employee: only one date sent', () => {
  const stored = { dateOfBirth: '2000-05-10', dateOfJoining: '2018-05-10' };

  it('new joining date is compared with the stored birth date', () => {
    expect(joiningUpdateError({ dateOfJoining: '2018-05-09' }, stored)).toBe(JOINING_AFTER_18_MESSAGE);
    expect(joiningUpdateError({ dateOfJoining: '2019-01-01' }, stored)).toBeNull();
  });

  it('new birth date is compared with the stored joining date', () => {
    // Born 11 May 2000 turns 18 on 11 May 2018, after the stored joining.
    expect(joiningUpdateError({ dateOfBirth: '2000-05-11' }, stored)).toBe(JOINING_AFTER_18_MESSAGE);
    expect(joiningUpdateError({ dateOfBirth: '1999-01-01' }, stored)).toBeNull();
  });

  it('old rows that already break the rule can still be edited when dates do not change', () => {
    const old = { dateOfBirth: '2000-05-10', dateOfJoining: '2015-01-01' };

    expect(joiningUpdateError({}, old)).toBeNull();
    expect(joiningUpdateError({ dateOfJoining: '2015-01-01' }, old)).toBeNull();
  });
});

describe('editEmployee service', () => {
  const auth = {
    userId: 'u1',
    employeeId: 'admin-1',
    employeeCode: 'EMP-001',
    name: 'Admin',
    email: 'a@example.com',
    role: 'MAIN_ADMIN',
    status: 'ACTIVE',
    permissions: [],
    salaryVisible: true,
  } as AuthContext;

  it('rejects a joining date before the stored birth date + 18 years, and writes nothing', async () => {
    const { db, calls } = createFakeDb((call) => {
      if (call.table === 'employees') {
        return {
          data: {
            id: 'e1',
            role: 'WORKER',
            user_id: 'user-e1',
            name: 'Worker',
            email: 'w@example.com',
            designation: 'Surveyor',
            date_of_birth: '2000-05-10',
            date_of_joining: '2018-05-10',
            salary_visible: false,
          },
        };
      }
    });

    await expect(
      editEmployee({} as Env, db, auth, 'e1', { dateOfJoining: '2018-05-09' }),
    ).rejects.toMatchObject({ fieldErrors: { dateOfJoining: [JOINING_AFTER_18_MESSAGE] } });

    expect(calls.some((call) => call.op === 'update' || call.op === 'insert')).toBe(false);
  });
});
