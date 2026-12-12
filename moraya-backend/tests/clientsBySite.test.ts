import { describe, expect, it } from 'vitest';

import { getSiteClients } from '../src/modules/sites/service';
import { siteClientsQuerySchema } from '../src/modules/sites/schemas';
import { createFakeDb, type FakeCall } from './helpers/fakeDb';

const SITE_A = '11111111-1111-4111-8111-111111111111';
const SITE_B = '22222222-2222-4222-8222-222222222222';
const SITE_EMPTY = '33333333-3333-4333-8333-333333333333';
const SITE_UNKNOWN = '44444444-4444-4444-8444-444444444444';

const SITES = [
  { id: SITE_A, client_name: 'Patil Developers' },
  { id: SITE_B, client_name: 'Bajare Associates' },
  { id: SITE_EMPTY, client_name: '   ' },
  { id: '55555555-5555-4555-8555-555555555555', client_name: 'Patil Developers' },
];

/** Behaves like the sites table: applies the `eq('id', ...)` filter if there is one. */
function sitesDb() {
  return createFakeDb((call: FakeCall) => {
    if (call.table !== 'sites') return { data: [] };

    const idFilter = call.filters.find((f) => f[0] === 'eq' && f[1] === 'id');
    const rows = idFilter ? SITES.filter((site) => site.id === idFilter[2]) : SITES;

    return { data: rows.map((site) => ({ client_name: site.client_name })) };
  });
}

describe('GET /sites/clients (client by site)', () => {
  it('with a site, returns only the client of that site', async () => {
    const { db, calls } = sitesDb();

    expect(await getSiteClients(db, SITE_A)).toEqual(['Patil Developers']);
    expect(await getSiteClients(db, SITE_B)).toEqual(['Bajare Associates']);
    expect(calls[0]?.filters).toContainEqual(['eq', 'id', SITE_A]);
  });

  it('a site with no client gives an empty list, not an error', async () => {
    const { db } = sitesDb();

    expect(await getSiteClients(db, SITE_EMPTY)).toEqual([]);
  });

  it('an unknown site gives an empty list, not an error', async () => {
    const { db } = sitesDb();

    expect(await getSiteClients(db, SITE_UNKNOWN)).toEqual([]);
  });

  it('without a site keeps the old behaviour: every distinct client, sorted, no blanks', async () => {
    const { db, calls } = sitesDb();

    expect(await getSiteClients(db)).toEqual(['Bajare Associates', 'Patil Developers']);
    expect(calls[0]?.filters.some((f) => f[0] === 'eq')).toBe(false);
  });

  it('a database error is thrown as an app error', async () => {
    const { db } = createFakeDb(() => ({ error: { message: 'boom', code: 'XX000' } }));

    await expect(getSiteClients(db, SITE_A)).rejects.toBeDefined();
  });
});

describe('siteClientsQuerySchema', () => {
  it('accepts no siteId and a valid uuid', () => {
    expect(siteClientsQuerySchema.safeParse({}).success).toBe(true);
    expect(siteClientsQuerySchema.safeParse({ siteId: SITE_A }).success).toBe(true);
  });

  it('rejects a siteId that is not a uuid', () => {
    expect(siteClientsQuerySchema.safeParse({ siteId: 'abc' }).success).toBe(false);
  });
});
