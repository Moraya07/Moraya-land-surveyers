import { describe, expect, it } from 'vitest';

import { checkSignatureFile, needsShrink, SIGNATURE_MAX_BYTES } from './signature';

describe('signature file check', () => {
  it('accepts JPEG, PNG and WebP', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(checkSignatureFile({ type, size: 1000 })).toEqual({ ok: true });
    }
  });

  it('rejects other types and empty files', () => {
    expect(checkSignatureFile({ type: 'application/pdf', size: 1000 })).toEqual({ ok: false, reason: 'type' });
    expect(checkSignatureFile({ type: 'image/gif', size: 1000 })).toEqual({ ok: false, reason: 'type' });
    expect(checkSignatureFile({ type: 'image/png', size: 0 })).toEqual({ ok: false, reason: 'empty' });
  });

  it('shrinks only files over the limit', () => {
    expect(needsShrink({ size: SIGNATURE_MAX_BYTES })).toBe(false);
    expect(needsShrink({ size: SIGNATURE_MAX_BYTES + 1 })).toBe(true);
  });
});
