import { describe, expect, it } from 'vitest';

import {
  AppError,
  fromSupabaseError,
} from '../src/lib/errors';

describe('fromSupabaseError', () => {
  it('maps INVALID_STATE RPC errors to 409', () => {
    const error = fromSupabaseError({
      message: 'INVALID_STATE: x',
    });

    expect(error).toBeInstanceOf(AppError);
    expect(error.status).toBe(409);
    expect(error.code).toBe('INVALID_STATE');
    expect(error.message).toBe('x');
  });

  it('maps PostgreSQL duplicate key errors to 409 DUPLICATE', () => {
    const error = fromSupabaseError({
      message: 'duplicate key value',
      code: '23505',
    });

    expect(error.status).toBe(409);
    expect(error.code).toBe('DUPLICATE');
  });

  it('maps NOT NULL / CHECK violations to a clear 422, not a 500', () => {
    for (const code of ['23502', '23514']) {
      const error = fromSupabaseError({
        message: 'null value in column "expense_no"',
        code,
      });

      expect(error.status).toBe(422);
      expect(error.code).toBe('VALIDATION_ERROR');
      expect(error.message).not.toContain('expense_no');
    }
  });

  it('maps unknown database errors to a generic 500', () => {
    const error = fromSupabaseError({
      message: 'private database connection details',
      code: 'UNKNOWN',
    });

    expect(error.status).toBe(500);
    expect(error.code).toBe('INTERNAL_ERROR');
    expect(error.message).not.toContain(
      'private database connection details',
    );
  });
});