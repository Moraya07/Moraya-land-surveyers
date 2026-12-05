
import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';

import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import { ApiError, applyFieldErrors, friendlyError } from '../../../api/errors';
import type { SiteDto, SiteStatus } from '../../../api/types';
import { PageHeader } from '../../../components/data/PageHeader';
import { Button } from '../../../components/ui/Button';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { FormField } from '../../../components/ui/fields/FormField';
import { MoneyInput } from '../../../components/ui/fields/MoneyInput';
import { Select } from '../../../components/ui/fields/Select';
import { TextInput } from '../../../components/ui/fields/TextInput';
import { useT } from '../../../i18n';
import { todayISO } from '../../../lib/format';
import { useToast } from '../../../components/ui/Toast';

const today = todayISO();

const SITE_STATUSES: SiteStatus[] = ['ACTIVE', 'COMPLETED', 'INACTIVE'];

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function buildSiteSchema(t: (key: string) => string) {
  return z.object({
    name: z.string().trim()
      .min(2, t('siteAdd.validationNameMin'))
      .max(120, t('siteAdd.validationNameMax')),
    location: z.string().trim()
      .min(2, t('siteAdd.validationLocationMin'))
      .max(150, t('siteAdd.validationLocationMax')),
    clientName: z.string().trim()
      .min(2, t('siteAdd.validationClientMin'))
      .max(120, t('siteAdd.validationClientMax')),
    siteDate: z.string().refine(
      isValidDate,
      t('siteAdd.validationDate'),
    ),
    defaultRatePaise: z.number().int()
      .positive(t('siteAdd.validationRate'))
      .nullable(),
    status: z.enum(['ACTIVE', 'COMPLETED', 'INACTIVE']),
  });
}

type SiteFormValues = z.infer<ReturnType<typeof buildSiteSchema>>;

const defaultValues: SiteFormValues = {
  name: '',
  location: '',
  clientName: '',
  siteDate: today,
  defaultRatePaise: null,
  status: 'ACTIVE',
};

function normalizeApiError(error: unknown): ApiError | null {
  if (error instanceof ApiError) return error;
  if (typeof error !== 'object' || error === null) return null;

  const record = error as Record<string, unknown>;
  if (typeof record.code !== 'string' || typeof record.message !== 'string') return null;

  const fieldErrors: Record<string, string[]> = {};
  if (typeof record.fieldErrors === 'object' && record.fieldErrors !== null) {
    for (const [field, messages] of Object.entries(record.fieldErrors)) {
      if (Array.isArray(messages)) {
        const strings = messages.filter((message): message is string => typeof message === 'string');
        if (strings.length > 0) fieldErrors[field] = strings;
      }
    }
  }

  return new ApiError({
    status: typeof record.status === 'number' ? record.status : 0,
    code: record.code,
    message: record.message,
    fieldErrors: Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined,
  });
}

function isSiteStatus(value: string): value is SiteStatus {
  return SITE_STATUSES.some((status) => status === value);
}

export function AddSitePage() {
  const { t } = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const schema = useMemo(() => buildSiteSchema(t), [t]);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [isDuplicate, setIsDuplicate] = useState(false);

  const clientsQuery = useQuery({
    queryKey: ['sites', 'clients'],
    queryFn: () => api.get<string[]>('/sites/clients'),
    staleTime: 5 * 60 * 1000,
  });

  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SiteFormValues>({
    resolver: zodResolver(schema),
    defaultValues,
    mode: 'onBlur',
  });

  useEffect(() => {
    document.title = `${t('siteAdd.title')} | Moraya`;
  }, [t]);

  const onSubmit = handleSubmit(async (values) => {
    setBannerError(null);
    setIsDuplicate(false);

    const payload = {
      ...(values.name.trim() ? { name: values.name.trim() } : {}),
      ...(values.location.trim() ? { location: values.location.trim() } : {}),
      ...(values.clientName.trim() ? { clientName: values.clientName.trim() } : {}),
      ...(values.siteDate ? { siteDate: values.siteDate } : {}),
      ...(values.defaultRatePaise !== null
        ? { defaultRatePaise: values.defaultRatePaise }
        : {}),
      ...(values.status ? { status: values.status } : {}),
    };

    try {
      const site = await api.post<SiteDto>('/sites', payload);
      await invalidate(queryClient, 'sites');
      toast.success(t('siteAdd.created'));
      reset(defaultValues);
      navigate(`/admin/sites/${site.id}`, { replace: true });
    } catch (error) {
      const normalized = normalizeApiError(error);
      if (normalized?.status === 409) {
        setIsDuplicate(true);
        setBannerError(t('siteAdd.duplicate'));
        return;
      }

      const applied = normalized
        ? applyFieldErrors(normalized, setError, {
            name: 'name',
            location: 'location',
            clientName: 'clientName',
            siteDate: 'siteDate',
            defaultRatePaise: 'defaultRatePaise',
            status: 'status',
          })
        : false;

      if (!applied) {
        setBannerError(friendlyError(normalized ?? error, t));
      }
    }
  });

  const nameField = register('name');
  const locationField = register('location');
  const clientField = register('clientName');

  const statusOptions = [
    { value: 'ACTIVE', label: t('status.ACTIVE') },
    { value: 'COMPLETED', label: t('status.COMPLETED') },
    { value: 'INACTIVE', label: t('status.INACTIVE') },
  ];

  return (
    <div className="mx-auto w-full max-w-2xl pb-24 sm:pb-6">
      <PageHeader title={t('siteAdd.title')} backTo="/admin/sites" />

      {bannerError && (
        <div
          className={`mb-5 rounded-lg border px-4 py-3 text-sm ${
            isDuplicate
              ? 'border-warn/40 bg-warn-soft text-warn'
              : 'border-bad/40 bg-bad-soft text-bad'
          }`}
          role="alert"
        >
          {bannerError}
        </div>
      )}

      <form
        id="add-site-form"
        onSubmit={onSubmit}
        noValidate
        className="space-y-5"
      >
        <FormField
          label={t('siteAdd.name')}
          htmlFor="site-name"
          required
          error={errors.name?.message}
        >
          <TextInput
            id="site-name"
            autoComplete="off"
            maxLength={120}
            {...nameField}
            invalid={Boolean(errors.name)}
          />
        </FormField>

        <FormField
          label={t('siteAdd.location')}
          htmlFor="site-location"
          required
          error={errors.location?.message}
        >
          <TextInput
            id="site-location"
            autoComplete="address-level2"
            maxLength={150}
            {...locationField}
            invalid={Boolean(errors.location)}
          />
        </FormField>

        <FormField
          label={t('siteAdd.client')}
          htmlFor="site-client"
          required
          error={errors.clientName?.message}
          hint={clientsQuery.isError ? t('siteAdd.clientsUnavailable') : undefined}
        >
          <TextInput
            id="site-client"
            list="site-client-suggestions"
            autoComplete="organization"
            maxLength={120}
            {...clientField}
            invalid={Boolean(errors.clientName)}
          />
          <datalist id="site-client-suggestions">
            {(clientsQuery.data ?? []).map((clientName) => (
              <option key={clientName} value={clientName} />
            ))}
          </datalist>
        </FormField>

        <FormField
          label={t('siteAdd.siteDate')}
          htmlFor="site-date"
          required
          error={errors.siteDate?.message}
        >
          <Controller
            control={control}
            name="siteDate"
            render={({ field }) => (
              <DateInput
                id="site-date"
                value={field.value}
                onChange={field.onChange}
                invalid={Boolean(errors.siteDate)}
              />
            )}
          />
        </FormField>

        <FormField
          label={t('siteAdd.rate')}
          htmlFor="site-rate"
          hint={t('siteAdd.rateHint')}
          error={errors.defaultRatePaise?.message}
        >
          <Controller
            control={control}
            name="defaultRatePaise"
            render={({ field }) => (
              <MoneyInput
                id="site-rate"
                value={field.value}
                onChange={field.onChange}
                invalid={Boolean(errors.defaultRatePaise)}
              />
            )}
          />
        </FormField>

        <FormField
          label={t('siteAdd.status')}
          htmlFor="site-status"
          required
          error={errors.status?.message}
        >
          <Controller
            control={control}
            name="status"
            render={({ field }) => (
              <Select
                id="site-status"
                value={field.value}
                onChange={(value) => {
                  if (isSiteStatus(value)) field.onChange(value);
                }}
                options={statusOptions}
                invalid={Boolean(errors.status)}
              />
            )}
          />
        </FormField>
      </form>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-4 py-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur-xl sm:static sm:mt-6 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <div className="mx-auto flex w-full max-w-2xl gap-3">
          <Button
            type="button"
            variant="secondary"
            fullWidth
            disabled={isSubmitting}
            onClick={() => navigate('/admin/sites')}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            form="add-site-form"
            fullWidth
            loading={isSubmitting}
            disabled={isSubmitting}
          >
            {t('siteAdd.create')}
          </Button>
        </div>
      </div>
    </div>
  );
}
