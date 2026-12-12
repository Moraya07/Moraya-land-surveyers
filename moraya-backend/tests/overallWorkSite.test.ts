import { describe, expect, it } from 'vitest';

import { workReports } from '../src/reports/work';
import { getReport } from '../src/reports/registry';
import type { ReportContext, ReportFilters } from '../src/reports/core';
import { createFakeDb, type FakeCall } from './helpers/fakeDb';

const SITE_A = { id: 'aaaaaaaa-0000-4000-8000-000000000001', name: 'Site A', location: 'Pune', client_name: 'Patil Developers' };
const SITE_B = { id: 'bbbbbbbb-0000-4000-8000-000000000002', name: 'Site B', location: 'Satara', client_name: 'Bajare Associates' };
const SITE_C = { id: 'cccccccc-0000-4000-8000-000000000003', name: 'Site C', location: 'Wai', client_name: 'Patil Developers' };

function work(id: string, site: typeof SITE_A, date: string, expensePaise: number | null, status = 'VERIFIED') {
  return {
    id,
    entry_no: `W-${id}`,
    work_date: date,
    work_time: '10:00',
    status,
    remarks: null,
    surveyor_id: 'emp-1',
    assistant_id: null,
    site,
    surveyor: { id: 'emp-1', name: 'Ravi', employee_code: 'EMP-001', designation: 'Surveyor' },
    assistant: null,
    expense: expensePaise === null ? null : { id: `e-${id}`, amount_paise: expensePaise, category: 'FOOD', categories: ['FOOD'], status },
  };
}

const WORK = [
  work('1', SITE_A, '2026-11-02', 50000),
  work('2', SITE_A, '2026-11-02', 25000), // same day: 1 visit, 2 entries
  work('3', SITE_A, '2026-11-09', null),
  work('4', SITE_B, '2026-11-05', 10000),
  work('5', SITE_B, '2026-11-06', 99900, 'PENDING_VERIFICATION'), // pending, not official
];

const INCOME = [
  { id: 'i1', site_id: SITE_A.id, income_date: '2026-11-03', amount_paise: 300000, received_paise: 200000, status: 'PARTIALLY_RECEIVED', site: SITE_A },
  { id: 'i2', site_id: SITE_A.id, income_date: '2026-11-20', amount_paise: 100000, received_paise: 100000, status: 'RECEIVED', site: SITE_A },
  { id: 'i3', site_id: SITE_B.id, income_date: '2026-11-07', amount_paise: 70000, received_paise: 0, status: 'PENDING', site: SITE_B },
  { id: 'i4', site_id: SITE_C.id, income_date: '2026-11-08', amount_paise: 40000, received_paise: 40000, status: 'RECEIVED', site: SITE_C }, // income, no work
  { id: 'i5', site_id: SITE_A.id, income_date: '2026-11-09', amount_paise: 90000, received_paise: 90000, status: 'CANCELLED', site: SITE_A }, // cancelled
];

/** Behaves like the DB for the filters these reports use. */
function db() {
  return createFakeDb((call: FakeCall) => {
    const eq = (column: string) => call.filters.find((f) => f[0] === 'eq' && f[1] === column)?.[2];
    const neq = (column: string) => call.filters.find((f) => f[0] === 'neq' && f[1] === column)?.[2];

    if (call.table === 'work_entries') {
      const status = eq('status');
      return { data: WORK.filter((row) => row.status === status) };
    }

    if (call.table === 'site_income') {
      const siteId = eq('site_id');
      return {
        data: INCOME.filter(
          (row) => (!siteId || row.site_id === siteId) && row.status !== neq('status'),
        ),
      };
    }

    return { data: [] };
  }).db;
}

function ctx(filters: Partial<ReportFilters> = {}): ReportContext {
  return {
    db: db(),
    auth: {} as ReportContext['auth'],
    now: new Date('2026-12-01T00:00:00Z'),
    filters: {
      period: 'custom',
      from: '2026-11-01',
      to: '2026-11-30',
      label: 'November 2026',
      ...filters,
    },
  };
}

function report(key: string) {
  const found = workReports.find((item) => item.key === key);
  if (!found) throw new Error(`missing ${key}`);
  return found;
}

describe('Overall Work by Site: Income + Expense (old key kept)', () => {
  it('is renamed, keeps the old key and is found in the registry', () => {
    const def = report('overall-work-site');

    expect(def.title).toBe('Overall Work by Site: Income + Expense');
    expect(getReport('overall-work-site')?.title).toBe('Overall Work by Site: Income + Expense');
  });

  it('returns work, expense and income per site with correct totals', async () => {
    const result = await report('overall-work-site').build(ctx());

    expect(result.title).toBe('Overall Work by Site: Income + Expense');
    expect(result.columns.map((c) => c.key)).toEqual([
      'site', 'clientName', 'workEntries', 'visits', 'expensePaise', 'incomePaise',
    ]);
    expect(result.rows).toEqual([
      { site: 'Site A', clientName: 'Patil Developers', workEntries: 3, visits: 2, expensePaise: 75000, incomePaise: 300000 },
      { site: 'Site B', clientName: 'Bajare Associates', workEntries: 1, visits: 1, expensePaise: 10000, incomePaise: 0 },
      // income but no verified work: row is kept so the income is not lost
      { site: 'Site C', clientName: 'Patil Developers', workEntries: 0, visits: 0, expensePaise: 0, incomePaise: 40000 },
    ]);
    expect(result.totals).toEqual({ workEntries: 4, visits: 3, expensePaise: 85000, incomePaise: 340000 });
    // pending (not verified) work is shown separately and never in the totals
    expect(result.pending).toEqual({ workEntries: 1, expensePaise: 99900 });
  });
});

describe('Overall Work by Site (no expense)', () => {
  it('is registered with the exact name', () => {
    expect(report('overall-work-site-no-expense').title).toBe('Overall Work by Site');
    expect(getReport('overall-work-site-no-expense')).toBeDefined();
  });

  it('has no expense column, total, pending amount or per-row value anywhere', async () => {
    const result = await report('overall-work-site-no-expense').build(ctx());

    expect(result.title).toBe('Overall Work by Site');
    expect(result.columns.map((c) => c.key)).toEqual([
      'site', 'clientName', 'workEntries', 'visits', 'incomePaise',
    ]);
    expect(result.rows).toEqual([
      { site: 'Site A', clientName: 'Patil Developers', workEntries: 3, visits: 2, incomePaise: 300000 },
      { site: 'Site B', clientName: 'Bajare Associates', workEntries: 1, visits: 1, incomePaise: 0 },
      { site: 'Site C', clientName: 'Patil Developers', workEntries: 0, visits: 0, incomePaise: 40000 },
    ]);
    expect(result.totals).toEqual({ workEntries: 4, visits: 3, incomePaise: 340000 });
    expect(result.pending).toEqual({ workEntries: 1 });
    // the report key itself says "no-expense"; nothing else may mention expense
    const { reportKey: _reportKey, ...content } = result;

    expect(JSON.stringify(content).toLowerCase()).not.toContain('expense');
  });
});

describe('both reports take the same filters', () => {
  const keys = ['overall-work-site', 'overall-work-site-no-expense'];

  it('site filter keeps one site (work and income)', async () => {
    for (const key of keys) {
      const result = await report(key).build(ctx({ siteId: SITE_A.id }));

      expect(result.rows.map((r) => r.site)).toEqual(['Site A']);
      expect(result.totals.workEntries).toBe(3);
      expect(result.totals.incomePaise).toBe(300000);
    }
  });

  it('client filter keeps only that client\'s sites', async () => {
    for (const key of keys) {
      const result = await report(key).build(ctx({ client: 'Patil Developers' }));

      expect(result.rows.map((r) => r.site)).toEqual(['Site A', 'Site C']);
      expect(result.totals.incomePaise).toBe(340000);
    }
  });

  it('site + client that do not belong together give an empty report, not an error', async () => {
    for (const key of keys) {
      const result = await report(key).build(ctx({ siteId: SITE_B.id, client: 'Patil Developers' }));

      expect(result.rows).toEqual([]);
      expect(result.totals.workEntries).toBe(0);
      expect(result.totals.incomePaise).toBe(0);
    }
  });

  it('date range is passed to both the work and the income query', async () => {
    const fake = createFakeDb(() => ({ data: [] }));

    for (const key of keys) {
      await report(key).build({ ...ctx({ from: '2026-11-10', to: '2026-11-15' }), db: fake.db });
    }

    const income = fake.calls.filter((c) => c.table === 'site_income');
    const workCalls = fake.calls.filter((c) => c.table === 'work_entries');

    expect(income).toHaveLength(2);
    expect(workCalls.length).toBeGreaterThanOrEqual(2);

    for (const call of [...income, ...workCalls]) {
      const columns = call.filters.filter((f) => f[0] === 'gte' || f[0] === 'lte').map((f) => f[2]);

      expect(columns).toContain('2026-11-10');
      expect(columns).toContain('2026-11-15');
    }
  });

  it('an employee filter leaves income out (income is not employee-specific) and says so', async () => {
    for (const key of keys) {
      const result = await report(key).build(ctx({ employeeId: 'emp-1' }));

      expect(result.totals.incomePaise).toBe(0);
      expect(result.rows.every((r) => r.incomePaise === 0)).toBe(true);
      expect(result.notes.some((n) => n.includes('not employee-specific'))).toBe(true);
    }
  });

  it('another work status is not official and shows that status only', async () => {
    const result = await report('overall-work-site-no-expense').build(ctx({ status: 'PENDING_VERIFICATION' }));

    expect(result.official).toBe(false);
    expect(result.totals.workEntries).toBe(1);
    expect(result.pending).toBeNull();
  });
});
