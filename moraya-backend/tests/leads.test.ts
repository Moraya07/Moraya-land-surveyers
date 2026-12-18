import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeCall } from './helpers/fakeDb';
import { resetRateLimitMemory } from '../src/middleware/rateLimit';
import type { Env } from '../src/types/env';

let calls: FakeCall[] = [];

vi.mock('../src/lib/supabase', () => ({
  getAdminClient: () => {
    const fake = createFakeDb((call) => {
      if (call.op === 'insert') return { data: { id: 'lead-1' } };
    });
    calls = fake.calls;
    return fake.db;
  },
  getAnonClient: () => {
    throw new Error('not used');
  },
}));

import { app } from '../src/app';

const SITE = 'https://morayalandsurveyors.com';

const baseEnv: Env = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'k',
  SUPABASE_ANON_KEY: 'k',
  AADHAAR_ENC_KEY: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  AADHAAR_HASH_KEY: 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB=',
  ALLOWED_ORIGINS: SITE,
  ENVIRONMENT: 'production',
  LEAD_HASH_SECRET: 'test-secret',
};

const valid = {
  name: 'Anita Mehta',
  phone: '+91 98765-43210',
  service: 'boundary-survey',
  location: 'Baner, Pune',
};

let ipCounter = 0;

function post(
  body: unknown,
  opts: { origin?: string | null; ip?: string; env?: Partial<Env> } = {},
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'CF-Connecting-IP': opts.ip ?? `203.0.113.${++ipCounter}`,
  };
  const origin = opts.origin === undefined ? SITE : opts.origin;
  if (origin) headers.Origin = origin;

  return app.request(
    '/api/public/leads',
    { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) },
    { ...baseEnv, ...opts.env },
  );
}

const errorOf = async (res: Response) =>
  (await res.json()) as { error: { code: string; fieldErrors?: Record<string, string[]> } };

describe('POST /api/public/leads', () => {
  beforeEach(() => {
    resetRateLimitMemory();
    calls = [];
  });

  it('saves a lead and returns 201 { data: { id } }, with no sign-in', async () => {
    const res = await post(valid);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ data: { id: 'lead-1' } });

    const insert = calls.find((c) => c.op === 'insert')!;
    expect(insert.table).toBe('website_leads');
    const row = insert.payload as Record<string, unknown>;
    expect(row.phone).toBe('+919876543210');
    expect(row.name).toBe('Anita Mehta');
    expect(row.email).toBeNull();
    expect(row.service).toBe('boundary-survey');
  });

  it('stores only a hash of the IP, never the IP', async () => {
    await post(valid, { ip: '198.51.100.7' });
    const row = calls.find((c) => c.op === 'insert')!.payload as { ip_hash: string };
    expect(row.ip_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain('198.51.100.7');
  });

  it('keeps ip_hash empty when no hash secret is set', async () => {
    await post(valid, { env: { LEAD_HASH_SECRET: undefined } });
    const row = calls.find((c) => c.op === 'insert')!.payload as { ip_hash: string | null };
    expect(row.ip_hash).toBeNull();
  });

  it('saves optional fields and utm, and treats empty strings as missing', async () => {
    const res = await post({
      ...valid,
      email: 'Anita@Example.com',
      company: '',
      message: 'Need a survey.',
      sourcePage: '/services/boundary-survey',
      utm: { source: 'google', medium: '', campaign: 'winter' },
      website: '',
    });
    expect(res.status).toBe(201);
    const row = calls.find((c) => c.op === 'insert')!.payload as Record<string, unknown>;
    expect(row.email).toBe('anita@example.com');
    expect(row.company).toBeNull();
    expect(row.utm).toEqual({ source: 'google', campaign: 'winter' });
    expect(row.source_page).toBe('/services/boundary-survey');
  });

  it('accepts the other phone spellings', async () => {
    for (const phone of ['9876543210', '09876543210', '919876543210', '+91-98765 43210']) {
      const res = await post({ ...valid, phone });
      expect(res.status, phone).toBe(201);
      const row = calls.find((c) => c.op === 'insert')!.payload as { phone: string };
      expect(row.phone).toBe('+919876543210');
    }
  });

  it('rejects a wrong origin, a missing origin and localhost in production with 403', async () => {
    for (const origin of ['https://evil.example', 'http://localhost:5173', 'https://www.morayalandsurveyors.com', null]) {
      const res = await post(valid, { origin });
      expect(res.status, String(origin)).toBe(403);
      expect((await errorOf(res)).error.code).toBe('FORBIDDEN');
    }
    expect(calls.filter((c) => c.op === 'insert')).toHaveLength(0);
  });

  it('allows localhost:5173 outside production', async () => {
    const res = await post(valid, { origin: 'http://localhost:5173', env: { ENVIRONMENT: 'development' } });
    expect(res.status).toBe(201);
  });

  it('rejects a bad phone with 422 and fieldErrors', async () => {
    for (const phone of ['12345', '5876543210', 'abcdefghij', '']) {
      const res = await post({ ...valid, phone });
      expect(res.status, phone).toBe(422);
      const body = await errorOf(res);
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(body.error.fieldErrors?.phone?.length).toBeGreaterThan(0);
    }
  });

  it('rejects missing or unknown fields with 422', async () => {
    const res = await post({ name: 'A', service: 'nope' });
    expect(res.status).toBe(422);
    const fields = Object.keys((await errorOf(res)).error.fieldErrors ?? {});
    expect(fields).toEqual(expect.arrayContaining(['name', 'phone', 'service', 'location']));
  });

  it('rejects a message over 2000 characters', async () => {
    const res = await post({ ...valid, message: 'x'.repeat(2001) });
    expect(res.status).toBe(422);
    expect((await errorOf(res)).error.fieldErrors?.message).toBeDefined();
    const ok = await post({ ...valid, message: 'x'.repeat(2000) });
    expect(ok.status).toBe(201);
  });

  it('rejects bad JSON with 400', async () => {
    const res = await post('{not json');
    expect(res.status).toBe(400);
  });

  it('honeypot: a filled website field gets a fake 201 and nothing is saved', async () => {
    const res = await post({ ...valid, website: 'http://spam.example' });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { data: { id: string } };
    expect(body.data.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(calls.filter((c) => c.op === 'insert')).toHaveLength(0);
  });

  it('rate limit: the sixth request in a minute from one IP gets 429', async () => {
    const ip = '192.0.2.50';
    for (let i = 0; i < 5; i += 1) expect((await post(valid, { ip })).status).toBe(201);
    const res = await post(valid, { ip });
    expect(res.status).toBe(429);
    expect((await errorOf(res)).error.code).toBe('RATE_LIMITED');
    expect(res.headers.get('Retry-After')).toBe('60');
    // another IP is not affected
    expect((await post(valid, { ip: '192.0.2.51' })).status).toBe(201);
  });

  it('uses the LEAD_IP_LIMITER binding when present', async () => {
    const keys: string[] = [];
    const LEAD_IP_LIMITER = {
      limit: async ({ key }: { key: string }) => {
        keys.push(key);
        return { success: false };
      },
    };
    const res = await post(valid, { ip: '192.0.2.60', env: { LEAD_IP_LIMITER } });
    expect(res.status).toBe(429);
    expect(keys).toEqual(['leads:ip:192.0.2.60']);
  });

  describe('Turnstile', () => {
    const env = { TURNSTILE_SECRET_KEY: 'ts-secret' };

    it('requires a token when the secret is set', async () => {
      const res = await post(valid, { env });
      expect(res.status).toBe(422);
      expect((await errorOf(res)).error.fieldErrors?.turnstileToken).toBeDefined();
      expect(calls.filter((c) => c.op === 'insert')).toHaveLength(0);
    });

    it('saves when Cloudflare says the token is good', async () => {
      const fetchMock = vi.fn(async () => new Response(JSON.stringify({ success: true })));
      vi.stubGlobal('fetch', fetchMock);
      const res = await post({ ...valid, turnstileToken: 'tok' }, { env, ip: '192.0.2.70' });
      expect(res.status).toBe(201);
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toContain('challenges.cloudflare.com/turnstile/v0/siteverify');
      const form = init.body as URLSearchParams;
      expect(form.get('secret')).toBe('ts-secret');
      expect(form.get('response')).toBe('tok');
      expect(form.get('remoteip')).toBe('192.0.2.70');
      vi.unstubAllGlobals();
    });

    it('returns 403 and saves nothing when the token fails', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: false }))));
      const res = await post({ ...valid, turnstileToken: 'bad' }, { env });
      expect(res.status).toBe(403);
      expect(calls.filter((c) => c.op === 'insert')).toHaveLength(0);
      vi.unstubAllGlobals();
    });

    it('fails closed with 503 when Cloudflare cannot be reached', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network'); }));
      const res = await post({ ...valid, turnstileToken: 'tok' }, { env });
      expect(res.status).toBe(503);
      expect(calls.filter((c) => c.op === 'insert')).toHaveLength(0);
      vi.unstubAllGlobals();
    });

    it('ignores the token when the secret is not set', async () => {
      const res = await post({ ...valid, turnstileToken: 'whatever' });
      expect(res.status).toBe(201);
    });
  });

  it('sends CORS headers for the website origin and answers the preflight', async () => {
    const res = await app.request(
      '/api/public/leads',
      {
        method: 'OPTIONS',
        headers: {
          Origin: SITE,
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'content-type',
        },
      },
      baseEnv,
    );
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(SITE);
    expect(res.headers.get('Access-Control-Allow-Headers')?.toLowerCase()).toContain('content-type');
  });

  it('does not open the rest of the API', async () => {
    const res = await app.request('/api/employees', { headers: { Origin: SITE } }, baseEnv);
    expect(res.status).toBe(401);
  });
});
