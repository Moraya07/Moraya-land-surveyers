import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

import { bankSettingsSchema } from '../src/modules/settings/schemas';
import { getSettings } from '../src/modules/settings/service';
import {
  checkSignature,
  getSignatureInfo,
  loadSignatureImage,
  removeSignature,
  saveSignature,
  signatureInfoFromValue,
} from '../src/modules/settings/signature';
import type { AuthContext } from '../src/types/env';
import { createFakeDb, type FakeCall } from './helpers/fakeDb';

const auth = { employeeId: 'admin', name: 'Admin' } as AuthContext;

const PNG = new Uint8Array(200);
PNG.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const JPEG = new Uint8Array(200);
JPEG.set([0xff, 0xd8, 0xff, 0xe0]);

describe('bank details (fields of the bill sheet)', () => {
  it('accepts the bank block exactly as on INVOICE_MS_25', () => {
    const parsed = bankSettingsSchema.parse({
      bankName: 'SHIKSHAN MAHARSHI DNYANDEV MOHEKAR MULTISTATE CO-OPERATIVE CREDIT SOCIETY LTD. MOHA',
      accountHolder: 'MORAYA LAND SURVEYORS',
      accountNumber: '000101607000001194',
      ifsc: 'RATN0000060',
      branch: 'ITKUR',
      upiId: null,
    });

    expect(parsed.ifsc).toBe('RATN0000060');
    expect(parsed.branch).toBe('ITKUR');
  });

  it('rejects a bad IFSC and a bad account number', () => {
    const base = { bankName: 'Bank', accountHolder: 'Moraya', branch: '', upiId: null };

    expect(bankSettingsSchema.safeParse({ ...base, accountNumber: '12', ifsc: 'RATN0000060' }).success).toBe(false);
    expect(bankSettingsSchema.safeParse({ ...base, accountNumber: '000101607000001194', ifsc: 'BAD' }).success).toBe(false);
  });
});

describe('signature image check', () => {
  it('accepts PNG and JPEG by content', () => {
    expect(checkSignature(PNG, 'image/png')).toEqual({ ok: true, type: 'image/png' });
    expect(checkSignature(JPEG, undefined)).toEqual({ ok: true, type: 'image/jpeg' });
  });

  it('rejects too large, empty and non-image files', () => {
    expect(checkSignature(new Uint8Array(600 * 1024), 'image/png')).toMatchObject({ ok: false, status: 413 });
    expect(checkSignature(new Uint8Array(10), 'image/png')).toMatchObject({ ok: false, status: 422 });
    expect(checkSignature(new Uint8Array(200).fill(65), 'image/png')).toMatchObject({ ok: false, status: 422 });
  });

  it('rejects a file whose declared type does not match its content', () => {
    expect(checkSignature(PNG, 'image/jpeg')).toMatchObject({ ok: false, status: 422 });
  });

  it('ignores a stored value that is not valid', () => {
    expect(signatureInfoFromValue(null)).toBeNull();
    expect(signatureInfoFromValue({ path: 'x' })).toBeNull();
    expect(signatureInfoFromValue({ path: 'signature', contentType: 'image/png', updatedAt: '2026-12-11T00:00:00Z' }))
      .toEqual({ contentType: 'image/png', updatedAt: '2026-12-11T00:00:00Z' });
  });
});

describe('signature save / read / remove', () => {
  function makeDb() {
    const uploads: Array<{ bucket: string; path: string; type: string }> = [];
    const removed: string[] = [];
    let stored: unknown = null;

    const fake = createFakeDb((call: FakeCall) => {
      if (call.table !== 'settings') return {};

      if (call.op === 'upsert') {
        const payload = call.payload as { key: string; value: unknown };
        stored = payload.value;

        return { data: { key: payload.key, value: payload.value } };
      }

      if (call.op === 'delete') {
        stored = null;

        return {};
      }

      const row = stored === null ? null : { key: 'signature', value: stored };

      return { data: call.single ? row : row ? [row] : [] };
    });

    const db = {
      ...(fake.db as unknown as Record<string, unknown>),
      storage: {
        from: (bucket: string) => ({
          upload: (path: string, _bytes: Uint8Array, opts: { contentType: string }) => {
            uploads.push({ bucket, path, type: opts.contentType });

            return Promise.resolve({ error: null });
          },
          remove: (paths: string[]) => {
            removed.push(...paths);

            return Promise.resolve({ error: null });
          },
          download: () => Promise.resolve({ data: new Blob([PNG]), error: null }),
        }),
      },
    } as unknown as SupabaseClient;

    return { db, uploads, removed, calls: fake.calls };
  }

  it('stores the file in the private bucket and the info in settings', async () => {
    const { db, uploads, calls } = makeDb();
    const info = await saveSignature(db, auth, PNG, 'image/png');

    expect(uploads).toEqual([{ bucket: 'company-assets', path: 'signature', type: 'image/png' }]);
    expect(info.contentType).toBe('image/png');
    expect(calls.some((c) => c.table === 'settings' && c.op === 'upsert')).toBe(true);
    expect(calls.some((c) => c.table === 'audit_logs' && c.op === 'insert')).toBe(true);
    expect(await getSignatureInfo(db)).toEqual(info);
  });

  it('does not touch storage when the file is not valid', async () => {
    const { db, uploads } = makeDb();

    await expect(saveSignature(db, auth, new Uint8Array(200).fill(1), 'image/png')).rejects.toMatchObject({ status: 422 });
    expect(uploads).toHaveLength(0);
  });

  it('returns the image for invoices and reports, and null after remove', async () => {
    const { db, removed } = makeDb();

    await saveSignature(db, auth, PNG, 'image/png');

    const image = await loadSignatureImage(db);

    expect(image?.contentType).toBe('image/png');
    expect(image?.bytes.length).toBe(200);

    await removeSignature(db, auth);

    expect(removed).toEqual(['signature']);
    expect(await loadSignatureImage(db)).toBeNull();
  });

  it('settings response has bank details and the signature info (null when none)', async () => {
    const { db } = makeDb();

    expect((await getSettings(db)).signature).toBeNull();

    await saveSignature(db, auth, PNG, 'image/png');

    const settings = await getSettings(db);

    expect(settings.signature?.contentType).toBe('image/png');
    expect(settings.bank).toBeDefined();
  });
});
