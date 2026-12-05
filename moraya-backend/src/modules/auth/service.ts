import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthContext, Env } from '../../types/env';
import { getAdminClient, getAnonClient } from '../../lib/supabase';
import { AppError } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import {
  findEmployeeByUserId,
  loadActiveEmployeeForUser,
  getEmployeeProfile,
  updateEmployeePreferences,
  toMePayload,
} from './repo';
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  RefreshInput,
  ResetPasswordInput,
  UpdatePreferencesInput,
} from './schemas';

const SESSION_EXPIRED_MESSAGE =
  'Your session has expired. Please sign in again.';

function getSessionTokens(session: {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  expires_in?: number;
}) {
  const expiresAt =
    session.expires_at ??
    Math.floor(Date.now() / 1000) + (session.expires_in ?? 3600);

  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt,
  };
}

export async function login(
  env: Env,
  input: LoginInput,
) {
  const anon = getAnonClient(env);
  const admin = getAdminClient(env);

  const { data, error } = await anon.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });

  if (error || !data.session || !data.user) {
    throw AppError.unauthenticated('Incorrect email or password.');
  }

  const { employee, permissions } = await loadActiveEmployeeForUser(
    admin,
    data.user.id,
  );

  const auth: AuthContext = {
    userId: employee.user_id,
    employeeId: employee.id,
    employeeCode: employee.employee_code,
    name: employee.name,
    email: employee.email,
    role: employee.role,
    status: 'ACTIVE',
    permissions,
    salaryVisible: employee.salary_visible,
  };

  return {
    ...getSessionTokens(data.session),
    user: toMePayload(auth, {
      designation: employee.designation,
      preferences: employee.preferences,
      photo_updated_at: employee.photo_updated_at,
    }),
  };
}

export async function refresh(
  env: Env,
  input: RefreshInput,
) {
  const anon = getAnonClient(env);
  const admin = getAdminClient(env);

  const { data, error } = await anon.auth.refreshSession({
    refresh_token: input.refreshToken,
  });

  if (error || !data.session || !data.user) {
    throw AppError.unauthenticated(SESSION_EXPIRED_MESSAGE);
  }

  // Re-check employee status before returning refreshed tokens.
  await loadActiveEmployeeForUser(admin, data.user.id);

  return getSessionTokens(data.session);
}

export async function logout(
  db: SupabaseClient,
  authorizationHeader: string | undefined,
): Promise<void> {
  const match = authorizationHeader?.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();

  if (!token) {
    throw AppError.unauthenticated();
  }

  // 'local' ends only this device's session. 'global' would also sign the
  // same account out of every other phone and browser.
  const { error } = await db.auth.admin.signOut(token, 'local');

  if (error) {
    throw AppError.internal();
  }
}

function allowedOrigins(env: Env): string[] {
  return (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0);
}

/**
 * Where the reset email link should land. Only an allowed frontend origin
 * is ever used, so a caller cannot point the link at another site.
 */
export function resolveResetRedirect(
  env: Env,
  requested: string | undefined,
): string | undefined {
  const origins = allowedOrigins(env);
  let origin = origins[0];

  if (requested) {
    try {
      const requestedOrigin = new URL(requested).origin;

      if (origins.includes(requestedOrigin)) {
        origin = requestedOrigin;
      }
    } catch {
      // Ignore a malformed URL and use the default origin.
    }
  }

  return origin ? `${origin}/reset-password` : undefined;
}

export async function forgotPassword(
  env: Env,
  input: ForgotPasswordInput,
): Promise<{ message: string }> {
  const anon = getAnonClient(env);
  const redirectTo = resolveResetRedirect(env, input.redirectTo);

  try {
    await anon.auth.resetPasswordForEmail(
      input.email,
      redirectTo ? { redirectTo } : undefined,
    );
  } catch {
    // Always return the same response to prevent account discovery.
  }

  return {
    message: 'If this email is registered, a reset link has been sent.',
  };
}

const RESET_LINK_INVALID_MESSAGE =
  'This reset link is invalid or has expired. Please request a new one.';

/**
 * A reset link signs the person in with a short-lived "recovery" session.
 * A normal password sign-in token must not be usable here, because it
 * would let someone change a password without knowing the old one.
 */
function isPasswordOnlySession(accessToken: string): boolean {
  try {
    const payload = accessToken.split('.')[1];

    if (!payload) return false;

    const json = atob(
      payload.replace(/-/g, '+').replace(/_/g, '/'),
    );

    const claims = JSON.parse(json) as {
      amr?: Array<{ method?: string }>;
    };

    if (!Array.isArray(claims.amr) || claims.amr.length === 0) {
      return false;
    }

    return claims.amr.every(
      (entry) =>
        entry.method === 'password' ||
        entry.method === 'token_refresh',
    );
  } catch {
    return false;
  }
}

export async function resetPassword(
  env: Env,
  input: ResetPasswordInput,
): Promise<{ message: string }> {
  const admin = getAdminClient(env);

  if (isPasswordOnlySession(input.accessToken)) {
    throw AppError.badRequest(RESET_LINK_INVALID_MESSAGE);
  }

  const { data, error } = await admin.auth.getUser(input.accessToken);

  if (error || !data.user) {
    throw new AppError(
      'RESET_LINK_INVALID',
      400,
      RESET_LINK_INVALID_MESSAGE,
    );
  }

  const { error: updateError } = await admin.auth.admin.updateUserById(
    data.user.id,
    { password: input.newPassword },
  );

  if (updateError) {
    throw AppError.internal();
  }

  // The reset ends every existing session for this account, including
  // the temporary one created by the link.
  try {
    await admin.auth.admin.signOut(input.accessToken, 'global');
  } catch {
    // The password is already changed; ignore sign-out failures.
  }

  try {
    const employee = await findEmployeeByUserId(admin, data.user.id);

    if (employee) {
      await writeAudit(admin, {
        actorId: employee.id,
        action: 'PASSWORD_RESET',
        entityType: 'AUTH',
        entityId: employee.id,
        summary: `${employee.name} reset their password`,
      });
    }
  } catch {
    // Auditing must not undo a successful reset.
  }

  return {
    message: 'Password updated. You can now sign in.',
  };
}

export async function getMe(
  db: SupabaseClient,
  auth: AuthContext,
) {
  const profile = await getEmployeeProfile(db, auth.employeeId);
  return toMePayload(auth, profile);
}

export async function patchMe(
  db: SupabaseClient,
  auth: AuthContext,
  input: UpdatePreferencesInput,
) {
  const profile = await updateEmployeePreferences(
    db,
    auth.employeeId,
    input,
  );

  return toMePayload(auth, profile);
}

export async function changePassword(
  env: Env,
  db: SupabaseClient,
  auth: AuthContext,
  input: ChangePasswordInput,
): Promise<{ message: string }> {
  const anon = getAnonClient(env);
  const admin = getAdminClient(env);

  const { error: signInError } = await anon.auth.signInWithPassword({
    email: auth.email,
    password: input.currentPassword,
  });

  if (signInError) {
    throw AppError.validation({
      currentPassword: ['Current password is incorrect.'],
    });
  }

  const { error: updateError } = await admin.auth.admin.updateUserById(
    auth.userId,
    { password: input.newPassword },
  );

  if (updateError) {
    throw AppError.internal();
  }

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'PASSWORD_CHANGED',
    entityType: 'AUTH',
    entityId: auth.employeeId,
    summary: `${auth.name} changed their password`,
  });

  return {
    message: 'Password changed successfully.',
  };
}