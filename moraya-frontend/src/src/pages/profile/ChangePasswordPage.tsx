import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';

import { api } from '../../api/client';
import { friendlyError } from '../../api/errors';
import { useAuth } from '../../api/session';
import { PageHeader } from '../../components/data/PageHeader';
import { Button } from '../../components/ui/Button';
import { PasswordInput } from '../../components/ui/fields/PasswordInput';
import { useT } from '../../i18n';
import { useToast } from '../../components/ui/Toast';

interface PasswordFormValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

interface ChangePasswordResponse {
  message: string;
}

function hasCurrentPasswordFieldError(error: unknown): boolean {
  if (
    typeof error !== 'object' ||
    error === null ||
    !('fieldErrors' in error)
  ) {
    return false;
  }

  const fieldErrors = error.fieldErrors;

  if (
    typeof fieldErrors !== 'object' ||
    fieldErrors === null ||
    !('currentPassword' in fieldErrors)
  ) {
    return false;
  }

  const messages = fieldErrors.currentPassword;

  return (
    Array.isArray(messages) &&
    messages.some(
      (message) =>
        typeof message === 'string' && message.length > 0,
    )
  );
}

export function ChangePasswordPage() {
  const { isAdmin } = useAuth();
  const { t } = useT();
  const toast = useToast();
  const navigate = useNavigate();

  const [submitting, setSubmitting] = useState(false);

  const schema = z
    .object({
      currentPassword: z
        .string()
        .min(1, t('validation.required'))
        .max(128, t('validation.maxLength', { n: 128 })),

      newPassword: z
        .string()
        .min(8, t('validation.passwordLength'))
        .max(72, t('validation.passwordLength'))
        .regex(
          /[A-Za-z]/,
          t('validation.passwordLetter'),
        )
        .regex(
          /[0-9]/,
          t('validation.passwordDigit'),
        ),

      confirmPassword: z
        .string()
        .min(1, t('validation.required')),
    })
    .superRefine((values, context) => {
      if (values.newPassword === values.currentPassword) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['newPassword'],
          message: t('password.ruleDifferent'),
        });
      }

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
    watch,
    setError,
    reset,
    formState: { errors, isValid },
  } = useForm<PasswordFormValues>({
    resolver: zodResolver(schema),
    mode: 'onChange',
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const currentPassword = watch('currentPassword');
  const newPassword = watch('newPassword');

  const requirements = [
    {
      key: 'rule8',
      satisfied: newPassword.length >= 8,
      label: t('password.rule8'),
    },
    {
      key: 'ruleLetter',
      satisfied: /[A-Za-z]/.test(newPassword),
      label: t('password.ruleLetter'),
    },
    {
      key: 'ruleDigit',
      satisfied: /[0-9]/.test(newPassword),
      label: t('password.ruleDigit'),
    },
    {
      key: 'ruleDifferent',
      satisfied:
        newPassword.length > 0 &&
        newPassword !== currentPassword,
      label: t('password.ruleDifferent'),
    },
  ];

  const onSubmit = async (values: PasswordFormValues) => {
    setSubmitting(true);

    try {
      await api.post<ChangePasswordResponse>(
        '/me/change-password',
        {
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
        },
      );

      toast.success(t('password.changed'));
      reset();

      navigate(
        isAdmin
          ? '/admin/profile'
          : '/worker/profile',
      );
    } catch (error) {
      if (hasCurrentPasswordFieldError(error)) {
        setError('currentPassword', {
          type: 'server',
          message: t('password.currentIncorrect'),
        });
      } else {
        toast.error(friendlyError(error, t));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[420px]">
      <PageHeader
        title={t('password.title')}
        backTo={
          isAdmin
            ? '/admin/profile'
            : '/worker/profile'
        }
      />

      <form
        noValidate
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-5 rounded-lg border border-line bg-surface p-4 sm:p-5"
      >
        <div>
          <label
            htmlFor="currentPassword"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            {t('password.current')}
          </label>

          <PasswordInput
            id="currentPassword"
            autoComplete="current-password"
            autoFocus
            invalid={Boolean(errors.currentPassword)}
            aria-describedby={
              errors.currentPassword
                ? 'currentPassword-error'
                : undefined
            }
            {...register('currentPassword')}
          />

          {errors.currentPassword?.message && (
            <p
              id="currentPassword-error"
              role="alert"
              className="mt-1.5 text-xs text-bad"
            >
              {errors.currentPassword.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="newPassword"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            {t('password.new')}
          </label>

          <PasswordInput
            id="newPassword"
            autoComplete="new-password"
            invalid={Boolean(errors.newPassword)}
            aria-describedby="password-requirements"
            {...register('newPassword')}
          />

          {errors.newPassword?.message && (
            <p
              id="newPassword-error"
              role="alert"
              className="mt-1.5 text-xs text-bad"
            >
              {errors.newPassword.message}
            </p>
          )}

          <ul
            id="password-requirements"
            className="mt-3 space-y-2"
            aria-live="polite"
          >
            {requirements.map((requirement) => (
              <li
                key={requirement.key}
                className={`flex items-center gap-2 text-xs ${
                  requirement.satisfied
                    ? 'text-ok'
                    : 'text-muted'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] ${
                    requirement.satisfied
                      ? 'border-ok bg-ok-soft'
                      : 'border-line'
                  }`}
                >
                  {requirement.satisfied ? '✓' : ''}
                </span>

                {requirement.label}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <label
            htmlFor="confirmPassword"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            {t('password.confirm')}
          </label>

          <PasswordInput
            id="confirmPassword"
            autoComplete="new-password"
            invalid={Boolean(errors.confirmPassword)}
            aria-describedby={
              errors.confirmPassword
                ? 'confirmPassword-error'
                : undefined
            }
            {...register('confirmPassword')}
          />

          {errors.confirmPassword?.message && (
            <p
              id="confirmPassword-error"
              role="alert"
              className="mt-1.5 text-xs text-bad"
            >
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          fullWidth
          loading={submitting}
          disabled={!isValid || submitting}
        >
          {t('password.update')}
        </Button>
      </form>
    </div>
  );
}