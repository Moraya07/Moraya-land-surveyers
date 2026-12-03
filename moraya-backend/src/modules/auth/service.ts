import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthContext, Env } from '../../types/env';
import { getAdminClient, getAnonClient } from '../../lib/supabase';
import { AppError } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import {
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

  const { error } = await db.auth.admin.signOut(token, 'global');

  if (error) {
    throw AppError.internal();
  }
}

export async function forgotPassword(
  env: Env,
  input: ForgotPasswordInput,
): Promise<{ message: string }> {
  const anon = getAnonClient(env);

  try {
    await anon.auth.resetPasswordForEmail(input.email);
  } catch {
    // Always return the same response to prevent account discovery.
  }

  return {
    message: 'If this email is registered, a reset link has been sent.',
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