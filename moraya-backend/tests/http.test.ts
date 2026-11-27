import { describe, expect, it } from 'vitest';

import { app } from '../src/app';
import type { Env } from '../src/types/env';

const env: Env = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
  SUPABASE_ANON_KEY: 'test-anon-key',
  AADHAAR_ENC_KEY: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  AADHAAR_HASH_KEY: 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB=',
  ALLOWED_ORIGINS: 'http://localhost:3000',
  ENVIRONMENT: 'test',
};

describe('HTTP basics', () => {
  it('returns a healthy response from the health endpoint', async () => {
    const response = await app.request(
      '/api/health',
      {},
      env,
    );

    const body = await response.json<{
      data: {
        status: string;
        time: string;
      };
    }>();

    expect(response.status).toBe(200);
    expect(body.data.status).toBe('ok');
    expect(Number.isNaN(Date.parse(body.data.time))).toBe(false);
  });

  it('returns the standard NOT_FOUND response for an unknown route', async () => {
    const response = await app.request(
      '/route-that-does-not-exist',
      {},
      env,
    );

    const body = await response.json<{
      error: {
        code: string;
        message: string;
        requestId: string;
      };
    }>();

    expect(response.status).toBe(404);
    expect(body.error.code).toBe('NOT_FOUND');
    expect(response.headers.get('X-Request-Id')).toBeTruthy();
    expect(body.error.requestId).toBeTruthy();
  });

  it('rejects a protected request without an Authorization header', async () => {
    const response = await app.request(
      '/api/me',
      {},
      env,
    );

    const body = await response.json<{
      error: {
        code: string;
        message: string;
        requestId: string;
      };
    }>();

    expect(response.status).toBe(401);
    expect(body.error.code).toBe('UNAUTHENTICATED');
    expect(body.error.message).toBeTruthy();
    expect(body.error.requestId).toBeTruthy();
  });

  it('returns a CORS header for an allowed origin', async () => {
    const response = await app.request(
      '/api/health',
      {
        method: 'OPTIONS',
        headers: {
          Origin: 'http://localhost:3000',
          'Access-Control-Request-Method': 'GET',
        },
      },
      env,
    );

    expect(response.headers.get('Access-Control-Allow-Origin')).toBeTruthy();
  });

  it('does not return a CORS header for a disallowed origin', async () => {
    const response = await app.request(
      '/api/health',
      {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://unauthorized.example',
          'Access-Control-Request-Method': 'GET',
        },
      },
      env,
    );

    expect(
      response.headers.get('Access-Control-Allow-Origin'),
    ).toBeNull();
  });
});