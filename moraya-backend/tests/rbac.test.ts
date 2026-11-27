import { Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { describe, expect, it } from 'vitest';

import { AppError } from '../src/lib/errors';

import {
  assertCanManageEmployee,
  assertNotSelf,
  assertTargetNotMainAdmin,
  hasPermission,
  requirePermission,
} from '../src/middleware/rbac';

import type {
  AppEnv,
  AuthContext,
  Permission,
} from '../src/types/env';

function makeAuth(
  role: AuthContext['role'],
  permissions: Permission[] = [],
): AuthContext {
  return {
    userId: 'user-1',
    employeeId: 'employee-1',
    employeeCode: 'EMP001',
    name: 'Test Employee',
    email: 'test@example.com',
    role,
    status: 'ACTIVE',
    permissions,
    salaryVisible: true,
  };
}

function createPermissionTestApp(auth: AuthContext) {
  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    c.set('auth', auth);
    await next();
  });

  app.onError((error, c) => {
    if (error instanceof AppError) {
      return c.json(
        {
          error: {
            code: error.code,
            message: error.message,
          },
        },
        error.status as ContentfulStatusCode,
      );
    }

    return c.text('Unexpected error', 500);
  });

  app.get(
    '/protected',
    requirePermission('site_management'),
    (c) => c.json({ data: { status: 'ok' } }),
  );

  return app;
}

function expectErrorCode(
  action: () => void,
  expectedCode: string,
): void {
  let caught: unknown;

  try {
    action();
  } catch (error) {
    caught = error;
  }

  expect(caught).toBeInstanceOf(AppError);
  expect((caught as AppError).code).toBe(expectedCode);
}

describe('RBAC helpers', () => {
  describe('hasPermission', () => {
    it('allows MAIN_ADMIN for any permission', () => {
      const auth = makeAuth('MAIN_ADMIN');

      expect(
        hasPermission(auth, 'billing_management'),
      ).toBe(true);
    });

    it('allows SUB_ADMIN only for held permissions', () => {
      const auth = makeAuth('SUB_ADMIN', [
        'employee_management',
      ]);

      expect(
        hasPermission(auth, 'employee_management'),
      ).toBe(true);

      expect(
        hasPermission(auth, 'site_management'),
      ).toBe(false);
    });

    it('does not grant permissions to WORKER', () => {
      const auth = makeAuth('WORKER', [
        'employee_management',
        'site_management',
      ]);

      expect(
        hasPermission(auth, 'employee_management'),
      ).toBe(false);

      expect(
        hasPermission(auth, 'site_management'),
      ).toBe(false);
    });
  });

  describe('requirePermission middleware', () => {
    it('allows MAIN_ADMIN', async () => {
      const app = createPermissionTestApp(
        makeAuth('MAIN_ADMIN'),
      );

      const response = await app.request('/protected');

      expect(response.status).toBe(200);
    });

    it('allows SUB_ADMIN with the required permission', async () => {
      const app = createPermissionTestApp(
        makeAuth('SUB_ADMIN', ['site_management']),
      );

      const response = await app.request('/protected');

      expect(response.status).toBe(200);
    });

    it('rejects SUB_ADMIN without the required permission', async () => {
      const app = createPermissionTestApp(
        makeAuth('SUB_ADMIN', ['employee_management']),
      );

      const response = await app.request('/protected');
      const body = await response.json<{
        error: { code: string };
      }>();

      expect(response.status).toBe(403);
      expect(body.error.code).toBe('FORBIDDEN');
    });

    it('rejects WORKER', async () => {
      const app = createPermissionTestApp(
        makeAuth('WORKER'),
      );

      const response = await app.request('/protected');

      expect(response.status).toBe(403);
    });
  });

  describe('assertCanManageEmployee', () => {
    it('allows a permitted SUB_ADMIN to manage WORKER', () => {
      const auth = makeAuth('SUB_ADMIN', [
        'employee_management',
      ]);

      expect(() =>
        assertCanManageEmployee(auth, {
          role: 'WORKER',
        }),
      ).not.toThrow();
    });

    it.each(['SUB_ADMIN', 'MAIN_ADMIN'] as const)(
      'does not allow SUB_ADMIN to manage %s',
      (role) => {
        const auth = makeAuth('SUB_ADMIN', [
          'employee_management',
        ]);

        expect(() =>
          assertCanManageEmployee(auth, { role }),
        ).toThrow();
      },
    );
  });

  describe('assertTargetNotMainAdmin', () => {
    it('throws LAST_MAIN_ADMIN for a MAIN_ADMIN target', () => {
      expectErrorCode(
        () =>
          assertTargetNotMainAdmin(
            { role: 'MAIN_ADMIN' },
            'deactivated',
          ),
        'LAST_MAIN_ADMIN',
      );
    });

    it('allows a non-MAIN_ADMIN target', () => {
      expect(() =>
        assertTargetNotMainAdmin(
          { role: 'WORKER' },
          'deactivated',
        ),
      ).not.toThrow();
    });
  });

  describe('assertNotSelf', () => {
    it('throws when the target employee is the caller', () => {
      const auth = makeAuth('SUB_ADMIN');

      expect(() =>
        assertNotSelf(auth, auth.employeeId),
      ).toThrow();
    });

    it('allows a different employee', () => {
      const auth = makeAuth('SUB_ADMIN');

      expect(() =>
        assertNotSelf(auth, 'employee-2'),
      ).not.toThrow();
    });
  });
});