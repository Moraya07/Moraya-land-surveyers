import { describe, expect, it } from 'vitest';

import {
  formatEmployeeCode,
  nextEmployeeCode,
  parseEmployeeCode,
} from '../src/lib/employeeCode';
import { insertWithNextCode } from '../src/modules/employees/service';
import { createEmployeeSchema, updateEmployeeSchema } from '../src/modules/employees/schemas';
import { createFakeDb, type FakeCall } from './helpers/fakeDb';

const EXISTING = ['EMP-001', 'EMP-002', 'EMP-003', 'EMP-004', 'EMP-019'];

describe('nextEmployeeCode (lowest unused number)', () => {
  it('formats with 3-digit padding', () => {
    expect(formatEmployeeCode(5)).toBe('EMP-005');
    expect(formatEmployeeCode(120)).toBe('EMP-120');
    expect(formatEmployeeCode(1000)).toBe('EMP-1000');
  });

  it('starts at EMP-001 when there are no employees', () => {
    expect(nextEmployeeCode([])).toBe('EMP-001');
  });

  it('001-004 and 019 give 005..018, then 020, then 021', () => {
    const codes = [...EXISTING];
    const given: string[] = [];

    for (let i = 0; i < 16; i += 1) {
      const next = nextEmployeeCode(codes);
      given.push(next);
      codes.push(next);
    }

    expect(given.slice(0, 14)).toEqual(
      Array.from({ length: 14 }, (_, i) => formatEmployeeCode(i + 5)),
    );
    expect(given[0]).toBe('EMP-005');
    expect(given[13]).toBe('EMP-018');
    expect(given[14]).toBe('EMP-020');
    expect(given[15]).toBe('EMP-021');
  });

  it('does not change or reuse existing codes, whatever the order', () => {
    expect(nextEmployeeCode(['EMP-019', 'EMP-002', 'EMP-001'])).toBe('EMP-003');
  });

  it('ignores codes in other formats', () => {
    expect(nextEmployeeCode(['EMP001', 'ADMIN-1', 'EMP-001'])).toBe('EMP-002');
    expect(parseEmployeeCode('EMP-000')).toBeNull();
    expect(parseEmployeeCode('emp-007')).toBe(7);
  });
});

describe('insertWithNextCode (parallel creates)', () => {
  const baseValues = {
    user_id: 'u', name: 'A', aadhaar_enc: 'x', aadhaar_hash: 'h', aadhaar_last4: '1234',
    email: 'a@b.c', designation: 'Surveyor', date_of_birth: '1990-01-01',
    date_of_joining: '2024-01-01', role: 'WORKER' as const, status: 'ACTIVE' as const,
    salary_visible: false, can_be_assistant: true, created_by: 'admin',
  };

  function makeDb(initial: string[]) {
    const stored = [...initial];
    const { db, calls } = createFakeDb((call: FakeCall) => {
      if (call.table !== 'employees') return {};

      if (call.op === 'insert') {
        const row = call.payload as { employee_code: string };

        if (stored.includes(row.employee_code)) {
          return {
            error: {
              code: '23505',
              message: 'duplicate key value violates unique constraint "employees_employee_code_key"',
            },
          };
        }

        stored.push(row.employee_code);

        return { data: { ...row, id: `id-${row.employee_code}` } };
      }

      return { data: stored.map((employee_code) => ({ employee_code })) };
    });

    return { db, calls, stored };
  }

  it('one create gets the lowest free number', async () => {
    const { db } = makeDb(EXISTING);
    const row = await insertWithNextCode(db, baseValues);

    expect(row.employee_code).toBe('EMP-005');
  });

  it('two creates at the same time never get the same ID', async () => {
    const { db, stored } = makeDb(EXISTING);
    const rows = await Promise.all([
      insertWithNextCode(db, baseValues),
      insertWithNextCode(db, baseValues),
    ]);

    const codes = rows.map((r) => r.employee_code).sort();

    expect(codes).toEqual(['EMP-005', 'EMP-006']);
    expect(new Set(stored).size).toBe(stored.length);
  });

  it('ten parallel creates all get different IDs, filling the gaps in order', async () => {
    const { db, stored } = makeDb(EXISTING);
    const rows = await Promise.all(
      Array.from({ length: 10 }, () => insertWithNextCode(db, baseValues)),
    );
    const codes = rows.map((r) => r.employee_code).sort();

    expect(new Set(codes).size).toBe(10);
    expect(codes).toEqual(Array.from({ length: 10 }, (_, i) => formatEmployeeCode(i + 5)));
    expect(new Set(stored).size).toBe(stored.length);
  });

  it('a non-code duplicate (email) is not retried', async () => {
    const { db, calls } = createFakeDb((call) => {
      if (call.op === 'insert') {
        return { error: { code: '23505', message: 'duplicate key value violates unique constraint "employees_email_lower_uq"' } };
      }

      return { data: [] };
    });

    await expect(insertWithNextCode(db, baseValues)).rejects.toMatchObject({ code: 'DUPLICATE' });
    expect(calls.filter((c) => c.op === 'insert')).toHaveLength(1);
  });
});

describe('client-sent employee ID is ignored', () => {
  const body = {
    name: 'Asha Patil', aadhaar: '234567890123', email: 'a@b.com', designation: 'Surveyor',
    dateOfBirth: '1990-01-01', dateOfJoining: '2024-01-01', initialPassword: 'abcdefg1',
  };

  it('create accepts but drops employeeCode', () => {
    const parsed = createEmployeeSchema.parse({ ...body, employeeCode: 'EMP-999' });

    expect('employeeCode' in parsed).toBe(false);
    expect(createEmployeeSchema.parse(body)).not.toHaveProperty('employeeCode');
  });

  it('update drops employeeCode (the ID cannot be edited)', () => {
    const parsed = updateEmployeeSchema.parse({ name: 'New Name', employeeCode: 'EMP-999' });

    expect(parsed).toEqual({ name: 'New Name' });
    expect(updateEmployeeSchema.safeParse({ employeeCode: 'EMP-999' }).success).toBe(false);
  });
});
