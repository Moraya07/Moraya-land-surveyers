
import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Briefcase, FileText, Receipt } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';

import { api } from '../../api/client';
import { useAuth } from '../../api/session';
import { friendlyError } from '../../api/errors';
import { Logo, LogoWithName } from '../../components/Logo';
import { PublicToolbar } from '../../components/layout/PublicToolbar';
import { Button } from '../../components/ui/Button';
import { FormField } from '../../components/ui/fields/FormField';
import { PasswordInput } from '../../components/ui/fields/PasswordInput';
import { TextInput } from '../../components/ui/fields/TextInput';
import { useT } from '../../i18n';

const loginSchema = z.object({
  email: z.string().trim().email('validation.email'),
  password: z.string().min(1, 'validation.required'),
});

const forgotSchema = z.object({
  email: z.string().trim().email('validation.email'),
});

type LoginValues = z.infer<typeof loginSchema>;
type ForgotValues = z.infer<typeof forgotSchema>;

interface ForgotPasswordResponse {
  message: string;
}

interface ApiFailure {
  status: number;
  code: string;
  message: string;
}

function isApiFailure(error: unknown): error is ApiFailure {
  if (typeof error !== 'object' || error === null) return false;

  const candidate = error as Record<string, unknown>;
  return (
    typeof candidate.status === 'number' &&
    typeof candidate.code === 'string' &&
    typeof candidate.message === 'string'
  );
}

function getRoleHome(role: string | undefined): string {
  return role === 'WORKER' ? '/worker' : '/admin';
}

function getSafeDestination(search: string, role: string | undefined): string {
  const requested = new URLSearchParams(search).get('next');

  if (
    requested &&
    requested.startsWith('/') &&
    !requested.startsWith('//') &&
    requested !== '/login'
  ) {
    return requested;
  }

  return getRoleHome(role);
}

export function LoginPage() {
  const { status, user, login } = useAuth();
  const { t } = useT();
  const navigate = useNavigate();
  const location = useLocation();

  const [view, setView] = useState<'login' | 'forgot'>('login');
  const [loginBanner, setLoginBanner] = useState('');
  const [forgotMessage, setForgotMessage] = useState('');
  const [forgotError, setForgotError] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
    mode: 'onSubmit',
  });

  const forgotForm = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
    mode: 'onSubmit',
  });

  useEffect(() => {
    document.title = `${t('login.title')} | Moraya`;
  }, [t]);

  useEffect(() => {
    if (status === 'authenticated' && user) {
      navigate(getSafeDestination(location.search, user.role), { replace: true });
    }
  }, [location.search, navigate, status, user]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;

    const timeout = window.setTimeout(() => {
      setCooldown((current) => Math.max(0, current - 1));
    }, 1000);

    return () => window.clearTimeout(timeout);
  }, [cooldown]);

  async function submitLogin(values: LoginValues): Promise<void> {
    setLoginBanner('');

    try {
      await login(values.email, values.password);
    } catch (error: unknown) {
      if (isApiFailure(error) && error.status === 401) {
        setLoginBanner(t('login.incorrect'));
        return;
      }

      if (isApiFailure(error) && error.code === 'ACCOUNT_INACTIVE') {
        setLoginBanner(t('login.inactive'));
        return;
      }

      setLoginBanner(
        isApiFailure(error) && error.code === 'NETWORK'
          ? t('errors.network')
          : friendlyError(error, t),
      );
    }
  }

  async function submitForgotPassword(values: ForgotValues): Promise<void> {
    setForgotError('');
    setForgotMessage('');

    try {
      const response = await api.post<ForgotPasswordResponse>(
        '/auth/forgot-password',
        { email: values.email.trim() },
      );

      setForgotMessage(
        typeof response?.message === 'string' && response.message.trim()
          ? response.message
          : t('login.sent'),
      );
    } catch (error: unknown) {
      if (isApiFailure(error) && error.code === 'NETWORK') {
        setForgotError(t('errors.network'));
        return;
      }

      // Keep account existence private: non-network failures receive the same
      // neutral confirmation as a successful request.
      setForgotMessage(t('login.sent'));
    }

    setCooldown(30);
  }

  function openForgotView(): void {
    setForgotError('');
    setForgotMessage('');
    setView('forgot');
    forgotForm.setValue('email', loginForm.getValues('email'));
  }

  function backToLogin(): void {
    setView('login');
    setForgotError('');
    setForgotMessage('');
  }

  if (status === 'loading' || status === 'authenticated') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-page px-4">
        <div className="flex flex-col items-center gap-4" aria-live="polite">
          <LogoWithName size={48} />
          <span className="text-sm text-muted">{t('common.loading')}</span>
        </div>
      </main>
    );
  }

  const emailError = loginForm.formState.errors.email?.message;
  const passwordError = loginForm.formState.errors.password?.message;
  const forgotEmailError = forgotForm.formState.errors.email?.message;

  return (
    <main className="min-h-[100dvh] bg-page text-ink lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      {/* Website view: brand panel beside the form. */}
      <div className="app-hero-worker hidden flex-col justify-between p-12 text-white lg:flex xl:p-16">
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-surface p-2 shadow-pop">
            <Logo size={40} />
          </span>
          <span className="text-sm font-semibold tracking-[0.12em]">
            MORAYA LAND SURVEYORS
          </span>
        </div>

        <div>
          <h2 className="max-w-[460px] text-[40px] font-bold leading-[1.15] tracking-tight">
            {t('landing.title')}
          </h2>

          <p className="mt-4 max-w-[440px] text-base leading-relaxed text-white/80">
            {t('landing.subtitle')}
          </p>

          <ul className="mt-8 flex flex-col gap-3">
            {[
              { key: 'landing.f1', icon: Briefcase },
              { key: 'landing.f2', icon: Receipt },
              { key: 'landing.f3', icon: FileText },
            ].map((item) => {
              const Icon = item.icon;

              return (
                <li key={item.key} className="flex items-center gap-3 text-sm font-medium">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  {t(`${item.key}.title`)}
                </li>
              );
            })}
          </ul>
        </div>

        <p className="text-xs text-white/60">© Moraya Land Surveyors</p>
      </div>

      <div className="relative flex min-h-[100dvh] items-center justify-center px-4 pb-[calc(var(--safe-bottom)+3rem)] pt-[calc(var(--safe-top)+5.5rem)] sm:py-12">
        <div className="absolute right-4 top-[calc(var(--safe-top)+1rem)] sm:right-6 sm:top-6">
          <PublicToolbar />
        </div>

        <section className="w-full max-w-[400px] rounded-xl border border-line bg-surface p-6 shadow-card max-sm:border-transparent max-sm:bg-transparent max-sm:px-1 max-sm:shadow-none sm:p-8">
          <div className="mb-7 flex justify-center lg:hidden">
            <LogoWithName size={52} />
          </div>

        {view === 'login' ? (
          <>
            <div className="mb-6 text-center">
              <h1 className="text-xl font-semibold tracking-tight text-ink">
                {t('login.title')}
              </h1>

              <p className="mt-2 text-sm leading-relaxed text-muted">
                {t('login.subtitle')}
              </p>
            </div>

            {loginBanner && (
              <div
                className="mb-4 rounded border border-bad bg-bad-soft px-3 py-2.5 text-sm text-bad"
                role="alert"
              >
                {loginBanner}
              </div>
            )}

            <form
              className="space-y-4"
              noValidate
              onSubmit={loginForm.handleSubmit(submitLogin)}
            >
              <FormField
                label={t('login.email')}
                htmlFor="login-email"
                required
                error={emailError ? t(emailError) : undefined}
              >
                <TextInput
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  autoFocus
                  inputMode="email"
                  placeholder={t('login.emailPlaceholder')}
                  {...loginForm.register('email')}
                  invalid={Boolean(emailError)}
                />
              </FormField>

              <FormField
                label={t('login.password')}
                htmlFor="login-password"
                required
                error={passwordError ? t(passwordError) : undefined}
              >
                <PasswordInput
                  id="login-password"
                  autoComplete="current-password"
                  placeholder={t('login.passwordPlaceholder')}
                  {...loginForm.register('password')}
                  invalid={Boolean(passwordError)}
                />
              </FormField>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={openForgotView}
                  className="touch rounded text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {t('login.forgot')}
                </button>
              </div>

              <Button
                type="submit"
                fullWidth
                loading={loginForm.formState.isSubmitting}
              >
                {t('login.signIn')}
              </Button>
            </form>

            <p className="mt-6 text-center text-xs leading-relaxed text-muted">
              {t('login.noAccount')}
            </p>
          </>
        ) : (
          <>
            <div className="mb-6 text-center">
              <h1 className="text-xl font-semibold tracking-tight text-ink">
                {t('login.forgotTitle')}
              </h1>

              <p className="mt-2 text-sm leading-relaxed text-muted">
                {t('login.forgotSubtitle')}
              </p>
            </div>

            {forgotMessage && (
              <div
                className="mb-4 rounded border border-line bg-neutral-soft px-3 py-3 text-sm text-ink"
                role="status"
                aria-live="polite"
              >
                {forgotMessage}
              </div>
            )}

            {forgotError && (
              <div
                className="mb-4 rounded border border-bad bg-bad-soft px-3 py-2.5 text-sm text-bad"
                role="alert"
              >
                {forgotError}
              </div>
            )}

            <form
              className="space-y-4"
              noValidate
              onSubmit={forgotForm.handleSubmit(submitForgotPassword)}
            >
              <FormField
                label={t('login.email')}
                htmlFor="forgot-email"
                required
                error={forgotEmailError ? t(forgotEmailError) : undefined}
              >
                <TextInput
                  id="forgot-email"
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  placeholder={t('login.emailPlaceholder')}
                  {...forgotForm.register('email')}
                  invalid={Boolean(forgotEmailError)}
                />
              </FormField>

              <Button
                type="submit"
                fullWidth
                loading={forgotForm.formState.isSubmitting}
                disabled={cooldown > 0 || forgotForm.formState.isSubmitting}
              >
                {cooldown > 0
                  ? t('login.sendAgainIn', { seconds: cooldown })
                  : t('login.sendLink')}
              </Button>
            </form>

            <button
              type="button"
              onClick={backToLogin}
              className="touch mt-4 w-full rounded text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t('login.backToSignIn')}
            </button>
          </>
        )}
        </section>
      </div>
    </main>
  );
}
