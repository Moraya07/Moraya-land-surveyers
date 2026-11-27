import { describe, expect, it } from 'vitest';

import type { Env } from '../src/types/env';

import {
  decryptAadhaar,
  encryptAadhaar,
  hashAadhaar,
  maskAadhaar,
} from '../src/lib/crypto';

function base64Key(byteValue: number): string {
  const bytes = new Uint8Array(32);
  bytes.fill(byteValue);

  let binary = '';

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary);
}

function createEnv(): Env {
  return {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
    SUPABASE_ANON_KEY: 'test-anon-key',
    AADHAAR_ENC_KEY: base64Key(11),
    AADHAAR_HASH_KEY: base64Key(22),
    ALLOWED_ORIGINS: 'http://localhost:3000',
    ENVIRONMENT: 'test',
  };
}

describe('Aadhaar cryptography helpers', () => {
  const env = createEnv();
  const aadhaar = '123456789012';

  it('encrypts and decrypts an Aadhaar value', async () => {
    const encrypted = await encryptAadhaar(env, aadhaar);
    const decrypted = await decryptAadhaar(env, encrypted);

    expect(encrypted).toMatch(/^v1:/);
    expect(decrypted).toBe(aadhaar);
  });

  it('uses a different random IV for each encryption', async () => {
    const first = await encryptAadhaar(env, aadhaar);
    const second = await encryptAadhaar(env, aadhaar);

    expect(first).not.toBe(second);
  });

  it('generates a stable SHA-256 HMAC hash', async () => {
    const first = await hashAadhaar(env, aadhaar);
    const second = await hashAadhaar(env, aadhaar);

    expect(first).toBe(second);
    expect(first).toMatch(/^[a-f0-9]{64}$/);
  });

  it('masks Aadhaar using its final four digits', () => {
    expect(maskAadhaar('1234')).toBe('XXXX XXXX 1234');
  });

  it('rejects an encryption key with the wrong length', async () => {
    const invalidEnv: Env = {
      ...env,
      AADHAAR_ENC_KEY: btoa('short-key'),
    };

    await expect(
      encryptAadhaar(invalidEnv, aadhaar),
    ).rejects.toMatchObject({
      code: 'INTERNAL_ERROR',
    });
  });
});