import { describe, expect, it } from 'vitest';

import { parseEmployeeCode } from '../src/lib/employeeCode';
import { lookupEmployees, listEmployees } from '../src/modules/employees/repo';
import { employeeListQuerySchema } from '../src/modules/employees/schemas';
import { findUsers } from '../src/modules/users/repo';
import { createFakeDb, type FakeCall, type FakeResult } from './helpers/fakeDb';

type Role = 'MAIN_ADMIN' | 'SUB_ADMIN' | 'WORKER';

interface Row {
  id: string;
  employee_code: string;
  role: Role;
  role_rank: number;
  employee_code_num: number | null;
}

// Mirrors the generated columns of 22_employee_order_columns.sql.
function makeRow(code: string, role: Role): Row {
  const rank = { MAIN_ADMIN: 1, SUB_ADMIN: 2, WORKER: 3 }[role];
  const num = /^EMP-[0-9]{1,9}$/.test(code) ? parseEmployeeCode(code) : null;

  return {
    id: `id-${code}`,
    employee_code: code,
    role,
    role_rank: rank,
    employee_code_num: num,
  };
}

// Scrambled on purpose. EMP-010 does not exist (gap); EMP-019 and EMP-1000
// have more digits than the rest; LEGACY-7 is not in EMP-### format.
const ROWS: Row[] = [
  makeRow('EMP-019', 'WORKER'),
  makeRow('EMP-002', 'SUB_ADMIN'),
  makeRow('EMP-009', 'WORKER'),
  makeRow('EMP-001', 'MAIN_ADMIN'),
  makeRow('EMP-011', 'WORKER'),
  makeRow('EMP-003', 'SUB_ADMIN'),
  makeRow('EMP-004', 'WORKER'),
  makeRow('EMP-1000', 'WORKER'),
  makeRow('LEGACY-7', 'WORKER'),
  makeRow('EMP-005', 'WORKER'),
  makeRow('EMP-008', 'WORKER'),
  makeRow('EMP-012', 'WORKER'),
];

const EXPECTED = [
  'EMP-001',
  'EMP-002',
  'EMP-003',
  'EMP-004',
  'EMP-005',
  'EMP-008',
  'EMP-009',
  'EMP-011',
  'EMP-012',
  'EMP-019',
  'EMP-1000',
  'LEGACY-7',
];

/** Applies the recorded .order() and .range() calls like PostgREST does. */
function respondWithDatabaseOrder(call: FakeCall): FakeResult | void {
  if (call.table !== 'employees') return undefined;

  const orders = call.filters.filter((f) => f[0] === 'order');
  const range = call.filters.find((f) => f[0] === 'range');

  const rows = [...ROWS].sort((a, b) => {
    for (const [, column, options] of orders as Array<
      [string, keyof Row, { ascending?: boolean; nullsFirst?: boolean }?]
    >) {
      const ascending = options?.ascending !== false;
      const x = a[column];
      const y = b[column];

      if (x === y) continue;
      // PostgreSQL: NULLs last on ascending unless nullsFirst is true.
      if (x === null) return options?.nullsFirst ? -1 : 1;
      if (y === null) return options?.nullsFirst ? 1 : -1;

      const result = x < y ? -1 : 1;
      return ascending ? result : -result;
    }
    return 0;
  });

  const from = Number(range?.[1] ?? 0);
  const to = Number(range?.[2] ?? rows.length - 1);

  return { data: rows.slice(from, to + 1), count: rows.length };
}

const orderCalls = (calls: FakeCall[]) =>
  calls
    .flatMap((c) => c.filters)
    .filter((f) => f[0] === 'order')
    .map((f) => f[1]);

describe('employees list default order', () => {
  it('is main admin, sub admins, workers, then Emp ID number', async () => {
    const { db } = createFakeDb(respondWithDatabaseOrder);

    const result = await listEmployees(db, {
      sort: 'default',
      page: 1,
      pageSize: 100,
    } as Parameters<typeof listEmployees>[1]);

    expect(result.rows.map((r) => (r as unknown as Row).employee_code)).toEqual(
      EXPECTED,
    );
  });

  it('keeps the same order across pages, with the gap and EMP-019', async () => {
    const seen: string[] = [];

    for (const page of [1, 2, 3, 4]) {
      const { db } = createFakeDb(respondWithDatabaseOrder);

      const result = await listEmployees(db, {
        sort: 'default',
        page,
        pageSize: 3,
      } as Parameters<typeof listEmployees>[1]);

      seen.push(
        ...result.rows.map((r) => (r as unknown as Row).employee_code),
      );
    }

    expect(seen).toEqual(EXPECTED);
    // EMP-010 is not there, EMP-011 simply follows EMP-009.
    expect(seen.indexOf('EMP-011')).toBe(seen.indexOf('EMP-009') + 1);
    // Numbers are compared as numbers: 019 before 1000, not as text.
    expect(seen.indexOf('EMP-019')).toBeLessThan(seen.indexOf('EMP-1000'));
  });

  it('sorts in the database, not the page, and pages with range()', async () => {
    const { db, calls } = createFakeDb(respondWithDatabaseOrder);

    await listEmployees(db, {
      sort: 'default',
      page: 2,
      pageSize: 5,
    } as Parameters<typeof listEmployees>[1]);

    expect(orderCalls(calls)).toEqual([
      'role_rank',
      'employee_code_num',
      'employee_code',
      'id',
    ]);
    expect(calls[0]?.filters).toContainEqual(['range', 5, 9]);
  });

  it('uses the sort the user picks instead of the default', async () => {
    const { db, calls } = createFakeDb(respondWithDatabaseOrder);

    await listEmployees(db, {
      sort: 'name:asc',
      page: 1,
      pageSize: 10,
    } as Parameters<typeof listEmployees>[1]);

    expect(orderCalls(calls)).toEqual(['name']);

    const other = createFakeDb(respondWithDatabaseOrder);
    await listEmployees(other.db, {
      sort: 'srNo:asc',
      page: 1,
      pageSize: 10,
    } as Parameters<typeof listEmployees>[1]);

    expect(orderCalls(other.calls)).toEqual(['sr_no']);
  });

  it('makes the default order the default of the list query', () => {
    expect(employeeListQuerySchema.parse({}).sort).toBe('default');
    expect(employeeListQuerySchema.parse({ sort: 'srNo:asc' }).sort).toBe(
      'srNo:asc',
    );
  });
});

describe('same order everywhere people are listed', () => {
  it('employee pickers (lookup) use it', async () => {
    const { db, calls } = createFakeDb(respondWithDatabaseOrder);

    const rows = await lookupEmployees(db);

    expect(orderCalls(calls)).toEqual([
      'role_rank',
      'employee_code_num',
      'employee_code',
      'id',
    ]);
    expect(rows.map((r) => r.employeeCode)).toEqual(EXPECTED);
  });

  it('the Users list uses it', async () => {
    const { db, calls } = createFakeDb((call) => {
      if (call.table === 'employee_permissions') return { data: [] };
      return respondWithDatabaseOrder(call);
    });

    await findUsers(db, { page: 1, pageSize: 25 });

    expect(orderCalls(calls)).toEqual([
      'role_rank',
      'employee_code_num',
      'employee_code',
      'id',
    ]);
  });
});
