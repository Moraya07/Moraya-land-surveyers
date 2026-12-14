import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';

import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import { ApiError, applyFieldErrors, friendlyError } from '../../../api/errors';
import type { EmployeeDetail } from '../../../api/types';
import { PageHeader } from '../../../components/data/PageHeader';
import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/fields/FormField';
import { TextInput } from '../../../components/ui/fields/TextInput';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { PasswordInput } from '../../../components/ui/fields/PasswordInput';
import { Switch } from '../../../components/ui/fields/Switch';
import { useT } from '../../../i18n';
import { todayISO } from '../../../lib/format';
import { formatEmployeeCode } from '../../../lib/employeeCode';
import { eighteenthBirthday, joinsBefore18 } from '../../../lib/joiningDate';
import { useToast } from '../../../components/ui/Toast';

const today = todayISO();

function subtractYears(value: string, years: number): string {
  const [yearText, monthText, dayText] = value.split('-');
  const year = Number(yearText) - years;
  const month = Number(monthText);
  const day = Number(dayText);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();

  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
}

const dobMax = subtractYears(today, 18);

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function buildEmployeeSchema(t: (key: string) => string) {
  return z.object({
    name: z.string().trim()
      .min(2, t('employeeAdd.validationNameMin'))
      .max(100, t('employeeAdd.validationNameMax')),

    aadhaar: z.string().refine(
      (value) => /^[2-9]\d{11}$/.test(value.replace(/\s/g, '')),
      t('employeeAdd.validationAadhaar'),
    ),

    email: z.string().trim().email(
      t('employeeAdd.validationEmail'),
    ),

    designation: z.string().trim()
      .min(2, t('employeeAdd.validationDesignationMin'))
      .max(60, t('employeeAdd.validationDesignationMax')),

    dateOfBirth: z.string().refine(
      (value) => isValidDate(value) && value <= dobMax,
      t('employeeAdd.validationDob'),
    ),

    dateOfJoining: z.string().refine(
      (value) => isValidDate(value) && value <= today,
      t('employeeAdd.validationJoining'),
    ),

    initialPassword: z.string()
      .min(8, t('employeeAdd.validationPasswordMin'))
      .max(72, t('employeeAdd.validationPasswordMax'))
      .refine(
        (value) => /[A-Za-z]/.test(value) && /\d/.test(value),
        t('employeeAdd.validationPasswordComplexity'),
      ),

    salaryVisible: z.boolean(),
    canBeAssistant: z.boolean(),
  }).superRefine((value, ctx) => {
    // The joining date cannot be before the 18th birthday.
    if (joinsBefore18(value.dateOfBirth, value.dateOfJoining)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dateOfJoining'],
        message: t('employeeAdd.validationJoiningBefore18'),
      });
    }
  });
}

type EmployeeFormValues = z.infer<
  ReturnType<typeof buildEmployeeSchema>
>;

const defaultValues: EmployeeFormValues = {
  name: '',
  aadhaar: '',
  email: '',
  designation: '',
  dateOfBirth: '',
  dateOfJoining: today,
  initialPassword: '',
  salaryVisible: false,
  canBeAssistant: true,
};

function formatAadhaarInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 12);

  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function createInitialPassword(): string {
  const alphabet =
    'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

  const random = new Uint32Array(10);

  window.crypto.getRandomValues(random);

  return Array.from(
    random,
    (value) => alphabet[value % alphabet.length],
  ).join('');
}

function normalizeApiError(error: unknown): ApiError | null {
  if (typeof error !== 'object' || error === null) {
    return null;
  }

  const record = error as Record<string, unknown>;

  if (
    typeof record.code !== 'string' ||
    typeof record.message !== 'string'
  ) {
    return null;
  }

  const fieldErrors: Record<string, string[]> = {};

  if (
    typeof record.fieldErrors === 'object' &&
    record.fieldErrors !== null
  ) {
    for (const [field, messages] of Object.entries(record.fieldErrors)) {
      if (Array.isArray(messages)) {
        const strings = messages.filter(
          (message): message is string =>
            typeof message === 'string',
        );

        if (strings.length > 0) {
          fieldErrors[field] = strings;
        }
      }
    }
  }

  return new ApiError({
    status:
      typeof record.status === 'number'
        ? record.status
        : 0,
    code: record.code,
    message: record.message,
    fieldErrors:
      Object.keys(fieldErrors).length > 0
        ? fieldErrors
        : undefined,
  });
}

export function AddEmployeePage() {
  const { t } = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const employeeSchema = useMemo(
    () => buildEmployeeSchema(t),
    [t],
  );

  const [bannerError, setBannerError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    getValues,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeSchema),
    defaultValues,
    mode: 'onBlur',
  });

  useEffect(() => {
    document.title = `${t('employeeAdd.title')} | Moraya`;
  }, [t]);

  // The joining date opens only after a valid date of birth (18 or older).
  const dateOfBirth = watch('dateOfBirth');
  const dobIsValid = isValidDate(dateOfBirth) && dateOfBirth <= dobMax;
  const joiningMin = dobIsValid ? eighteenthBirthday(dateOfBirth) : undefined;

  function changeDateOfBirth(value: string, onChange: (value: string) => void) {
    onChange(value);

    const joining = getValues('dateOfJoining');

    if (joining && joinsBefore18(value, joining)) {
      // Too early for the new birth date: clear it and say why.
      setValue('dateOfJoining', '', { shouldDirty: true });
      setError('dateOfJoining', {
        type: 'custom',
        message: t('employeeAdd.validationJoiningBefore18'),
      });
    } else {
      clearErrors('dateOfJoining');
    }
  }

  const onSubmit = handleSubmit(async (values) => {
    setBannerError(null);

    const payload = {
      ...values,
      aadhaar: values.aadhaar.replace(/\s/g, ''),
    };

    try {
      const employee = await api.post<EmployeeDetail>(
        '/employees',
        payload,
      );

      await invalidate(queryClient, 'employees', 'lookup');

      toast.success(
        `${t('employeeAdd.created')} ${formatEmployeeCode(employee.employeeCode)}`,
      );

      // Clear sensitive form values after successful creation.
      reset(defaultValues);
      setBannerError(null);

      navigate(`/admin/employees/${employee.id}`, {
        replace: true,
      });
    } catch (error) {
      const normalized = normalizeApiError(error);

      const applied = normalized
        ? applyFieldErrors(normalized, setError, {
            email: 'email',
            aadhaar: 'aadhaar',
          })
        : false;

      if (!applied) {
        setBannerError(
          friendlyError(normalized ?? error, t),
        );
      }
    }
  });

  const nameField = register('name');
  const aadhaarField = register('aadhaar');
  const emailField = register('email');
  const designationField = register('designation');
  const passwordField = register('initialPassword');

  return (
    <div className="mx-auto w-full max-w-2xl pb-24 sm:pb-6">
      <PageHeader
        title={t('employeeAdd.title')}
        backTo="/admin/employees"
      />

      <div className="mb-5 rounded-lg border border-line bg-page px-4 py-3 text-sm leading-relaxed text-muted">
        {t('employeeAdd.note')}
      </div>

      {bannerError && (
        <div
          className="mb-5 rounded-lg border border-bad/40 bg-bad-soft px-4 py-3 text-sm text-bad"
          role="alert"
        >
          {bannerError}
        </div>
      )}

      <form
        id="add-employee-form"
        onSubmit={onSubmit}
        noValidate
        className="space-y-5"
      >
        <FormField
          label={t('employeeAdd.name')}
          htmlFor="employee-name"
          required
          error={errors.name?.message}
        >
          <TextInput
            id="employee-name"
            autoComplete="name"
            maxLength={100}
            {...nameField}
            invalid={Boolean(errors.name)}
          />
        </FormField>

        <FormField
          label={t('employeeAdd.code')}
          htmlFor="employee-code"
          hint={t('employeeAdd.codeHint')}
        >
          <TextInput
            id="employee-code"
            value={t('employeeAdd.codeAuto')}
            readOnly
            disabled
            aria-readonly="true"
          />
        </FormField>

        <FormField
          label={t('employeeAdd.aadhaar')}
          htmlFor="employee-aadhaar"
          required
          hint={t('employeeAdd.aadhaarHint')}
          error={errors.aadhaar?.message}
        >
          <TextInput
            id="employee-aadhaar"
            inputMode="numeric"
            autoComplete="off"
            maxLength={14}
            {...aadhaarField}
            onChange={(event) => {
              setValue(
                'aadhaar',
                formatAadhaarInput(event.currentTarget.value),
                {
                  shouldDirty: true,
                  shouldValidate: Boolean(errors.aadhaar),
                },
              );
            }}
            invalid={Boolean(errors.aadhaar)}
          />
        </FormField>

        <FormField
          label={t('employeeAdd.email')}
          htmlFor="employee-email"
          required
          error={errors.email?.message}
        >
          <TextInput
            id="employee-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            maxLength={254}
            {...emailField}
            invalid={Boolean(errors.email)}
          />
        </FormField>

        <FormField
          label={t('employeeAdd.designation')}
          htmlFor="employee-designation"
          required
          error={errors.designation?.message}
        >
          <TextInput
            id="employee-designation"
            maxLength={60}
            {...designationField}
            invalid={Boolean(errors.designation)}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FormField
            label={t('employeeAdd.dob')}
            htmlFor="employee-dob"
            required
            error={errors.dateOfBirth?.message}
          >
            <Controller
              control={control}
              name="dateOfBirth"
              render={({ field }) => (
                <DateInput
                  id="employee-dob"
                  value={field.value}
                  onChange={(value) => changeDateOfBirth(value, field.onChange)}
                  max={dobMax}
                  invalid={Boolean(errors.dateOfBirth)}
                />
              )}
            />
          </FormField>

          <FormField
            label={t('employeeAdd.joining')}
            htmlFor="employee-joining"
            required
            hint={dobIsValid ? undefined : t('employeeAdd.joiningNeedsDob')}
            error={errors.dateOfJoining?.message}
          >
            <Controller
              control={control}
              name="dateOfJoining"
              render={({ field }) => (
                <DateInput
                  id="employee-joining"
                  value={field.value}
                  onChange={field.onChange}
                  min={joiningMin}
                  max={today}
                  disabled={!dobIsValid}
                  invalid={Boolean(errors.dateOfJoining)}
                />
              )}
            />
          </FormField>
        </div>

        <FormField
          label={t('employeeAdd.password')}
          htmlFor="employee-password"
          required
          hint={t('employeeAdd.passwordHint')}
          error={errors.initialPassword?.message}
        >
          <div className="flex min-w-0 gap-2">
            <div className="min-w-0 flex-1">
              <PasswordInput
                id="employee-password"
                autoComplete="new-password"
                maxLength={72}
                {...passwordField}
                invalid={Boolean(errors.initialPassword)}
              />
            </div>

            <Button
              type="button"
              variant="ghost"
              className="shrink-0"
              onClick={() =>
                setValue(
                  'initialPassword',
                  createInitialPassword(),
                  {
                    shouldDirty: true,
                    shouldValidate: true,
                  },
                )
              }
            >
              {t('employeeAdd.generate')}
            </Button>
          </div>
        </FormField>

        <div className="rounded-lg border border-line bg-surface px-4 py-3">
          <Controller
            control={control}
            name="salaryVisible"
            render={({ field }) => (
              <Switch
                id="employee-salary-visible"
                checked={field.value}
                onChange={field.onChange}
                label={t('employeeAdd.salaryVisible')}
              />
            )}
          />
        </div>

        <div className="rounded-lg border border-line bg-surface px-4 py-3">
          <Controller
            control={control}
            name="canBeAssistant"
            render={({ field }) => (
              <Switch
                id="employee-can-be-assistant"
                checked={field.value}
                onChange={field.onChange}
                label={t('employeeAdd.canBeAssistant')}
              />
            )}
          />
        </div>
      </form>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-4 py-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur-xl sm:static sm:mt-6 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <div className="mx-auto flex w-full max-w-2xl gap-3">
          <Button
            type="button"
            variant="secondary"
            fullWidth
            disabled={isSubmitting}
            onClick={() => navigate('/admin/employees')}
          >
            {t('common.cancel')}
          </Button>

          <Button
            type="submit"
            form="add-employee-form"
            fullWidth
            loading={isSubmitting}
            disabled={isSubmitting}
          >
            {t('employeeAdd.create')}
          </Button>
        </div>
      </div>
    </div>
  );
}