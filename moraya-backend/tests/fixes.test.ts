import { describe, expect, it } from 'vitest';

import { app } from '../src/app';
import { mulQtyRate } from '../src/lib/money';
import { createInvoiceBodySchema } from '../src/modules/invoices/schemas';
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

const baseInvoice = {
  siteId: '11111111-1111-4111-8111-111111111111',
  invoiceDate: '2026-01-01',
};

describe('invoice quantity validation', () => {
  it.each([0.07, 0.29, 1.1, 1.15, 4.35, 2.5, 7])(
    'accepts valid quantity %s',
    (quantity) => {
      const result = createInvoiceBodySchema.safeParse({
        ...baseInvoice,
        items: [{ description: 'Visit', quantity, ratePaise: 100 }],
      });
      expect(result.success).toBe(true);
    },
  );

  it('rejects more than two decimal places', () => {
    const result = createInvoiceBodySchema.safeParse({
      ...baseInvoice,
      items: [{ description: 'Visit', quantity: 1.005, ratePaise: 100 }],
    });
    expect(result.success).toBe(false);
  });

  it('rounds half-up on hundredths without float noise', () => {
    expect(mulQtyRate(1.005, 100000)).toBe(101000);
    expect(mulQtyRate(7, 500000)).toBe(3500000);
    expect(mulQtyRate(2.5, 33333)).toBe(83333);
  });
});

describe('CORS uses the ALLOWED_ORIGINS allowlist', () => {
  it('echoes the allowed origin, never a wildcard', async () => {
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

    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(
      'http://localhost:3000',
    );
  });
});
