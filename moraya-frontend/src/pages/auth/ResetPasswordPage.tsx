import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';

import { api } from '../../api/client';
import { friendlyError } from '../../api/errors';
import { LogoWithName } from '../../components/Logo';
import { PublicToolbar } from '../../components/layout/PublicToolbar';
import { Button } from '../../components/ui/Button';
import { FormField } from '../../components/ui/fields/FormField';
import { PasswordInput } from '../../components/ui/fields/PasswordInput';
import { useT } from '../../i18n';

interface ResetValues {
  newPassword: string;
  confirmPassword: string;
}

/**
 * The reset email link opens this page as
 *   /reset-password#access_token=...&type=recovery
 * Reading is side-effect free; the token is removed from the address bar in
 * an effect so it does not stay in browser history.
 */
function readRecoveryToken(): string | null {
  const hash = window.location.hash.replace(/^#/, '');

  if (!hash) return null;

  const params = new URLSearchParams(hash);
  const token = params.get('access_token');
  const type = params.get('type');
  const failed = params.get('error') || params.get('error_code');

  if (failed || !token || (type !== null && type !== 'recovery')) {
    return null;
  }

  return token;
}

export function ResetPasswordPage() {
  const { t } = useT();

  const [token] = useState<string | null>(() => readRecoveryToken());
  const [done, setDone] = useState(false);
  const [serverError, setServerError] = useState('');
  const [linkExpired, setLinkExpired] = useState(false);

  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}`,
      );
    }
  }, []);

  useEffect(() => {
    document.title = `${t('reset.title')} | Moraya`;
  }, [t]);

  const schema = z
    .object({
      newPassword: z
        .string()
        .min(8, t('validation.passwordLength'))
        .max(72, t('validation.passwordLength'))
        .regex(/[A-Za-z]/, t('validation.passwordLetter'))
        .regex(/[0-9]/, t('validation.passwordDigit')),
      confirmPassword: z.string().min(1, t('validation.required')),
    })
    .superRefine((values, context) => {
      if (values.confirmPassword !== values.newPassword) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['confirmPassword'],
          message: t('validation.passwordMatch'),
        });
      }
    });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(schema),
    defaultValues: { newPassword: '', confirmPassword: '' },
    mode: 'onSubmit',
  });

  async function onSubmit(values: ResetValues): Promise<void> {
    if (!token) return;

    setServerError('');

    try {
      await api.post<{ message: string }>('/auth/reset-password', {
        accessToken: token,
        newPassword: values.newPassword,
      });

      setDone(true);
    } catch (error: unknown) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? (error as { code?: unknown }).code
          : undefined;

      if (code === 'RESET_LINK_INVALID' || code === 'BAD_REQUEST') {
        setLinkExpired(true);
        return;
      }

      setServerError(friendlyError(error, t));
    }
  }

  const unusable = !token || linkExpired;

  return (
    <main className="relative flex min-h-[100dvh] items-center justify-center bg-page px-4 py-12 text-ink">
      <div className="absolute right-4 top-[calc(var(--safe-top)+1rem)] sm:right-6 sm:top-6">
        <PublicToolbar />
      </div>

      <section className="w-full max-w-[400px] rounded-xl border border-line bg-surface p-6 shadow-card sm:p-8">
        <div className="mb-7 flex justify-center">
          <LogoWithName size={52} />
        </div>

        {done ? (
          <div className="space-y-5 text-center">
            <p
              className="rounded border border-line bg-neutral-soft px-3 py-3 text-sm text-ink"
              role="status"
            >
              {t('reset.done')}
            </p>

            <Link
              to="/login"
              className="touch inline-flex w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-h focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t('reset.goToSignIn')}
            </Link>
          </div>
        ) : unusable ? (
          <div className="space-y-5 text-center">
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              {t('reset.invalidTitle')}
            </h1>

            <p className="text-sm leading-relaxed text-muted">
              {t('reset.invalidBody')}
            </p>

            <Link
              to="/login"
              className="touch inline-flex w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-h focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t('reset.requestNew')}
            </Link>
          </div>
        ) : (
          <>
            <div className="mb-6 text-center">
              <h1 className="text-xl font-semibold tracking-tight text-ink">
                {t('reset.title')}
              </h1>

              <p className="mt-2 text-sm leading-relaxed text-muted">
                {t('reset.subtitle')}
              </p>
            </div>

            {serverError && (
              <div
                className="mb-4 rounded border border-bad bg-bad-soft px-3 py-2.5 text-sm text-bad"
                role="alert"
              >
                {serverError}
              </div>
            )}

            <form
              className="space-y-4"
              noValidate
              onSubmit={handleSubmit(onSubmit)}
            >
              <FormField
                label={t('reset.new')}
                htmlFor="reset-new"
                required
                error={errors.newPassword?.message}
              >
                <PasswordInput
                  id="reset-new"
                  autoComplete="new-password"
                  autoFocus
                  invalid={Boolean(errors.newPassword)}
                  {...register('newPassword')}
                />
              </FormField>

              <FormField
                label={t('reset.confirm')}
                htmlFor="reset-confirm"
                required
                error={errors.confirmPassword?.message}
              >
                <PasswordInput
                  id="reset-confirm"
                  autoComplete="new-password"
                  invalid={Boolean(errors.confirmPassword)}
                  {...register('confirmPassword')}
                />
              </FormField>

              <Button type="submit" fullWidth loading={isSubmitting}>
                {t('reset.submit')}
              </Button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
