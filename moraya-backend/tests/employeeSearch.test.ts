import { describe, expect, it } from 'vitest';

import { listEmployees } from '../src/modules/employees/repo';
import { createFakeDb } from './helpers/fakeDb';

type Query = Parameters<typeof listEmployees>[1];

describe('employees list search and role filter', () => {
  it('search also finds by designation', async () => {
    const { db, calls } = createFakeDb(() => ({ data: [], count: 0 }));

    await listEmployees(db, {
      q: 'surveyor',
      sort: 'default',
      page: 1,
      pageSize: 25,
    } as Query);

    const or = calls[0]?.filters.find((f) => f[0] === 'or');
    expect(String(or?.[1])).toContain('designation.ilike.%surveyor%');
    // name, employee ID and email still work
    expect(String(or?.[1])).toContain('name.ilike.%surveyor%');
    expect(String(or?.[1])).toContain('employee_code.ilike.%surveyor%');
    expect(String(or?.[1])).toContain('email.ilike.%surveyor%');
  });

  it('the role filter is still a filter by role', async () => {
    const { db, calls } = createFakeDb(() => ({ data: [], count: 0 }));

    await listEmployees(db, {
      role: 'WORKER',
      sort: 'default',
      page: 1,
      pageSize: 25,
    } as Query);

    expect(calls[0]?.filters).toContainEqual(['eq', 'role', 'WORKER']);
  });
});
