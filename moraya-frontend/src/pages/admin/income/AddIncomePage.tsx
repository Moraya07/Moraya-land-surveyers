import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { z } from 'zod';

import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type {
  SiteDto,
  IncomeListItem,
  IncomeStatus,
} from '../../../api/types';

import { useReturnTo } from '../../../lib/returnTo';
import { useT } from '../../../i18n';
import { PageHeader } from '../../../components/data/PageHeader';
import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/fields/FormField';
import { SearchSelect } from '../../../components/ui/fields/SearchSelect';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { MoneyInput } from '../../../components/ui/fields/MoneyInput';
import { Select } from '../../../components/ui/fields/Select';
import { TextInput } from '../../../components/ui/fields/TextInput';
import { Textarea } from '../../../components/ui/fields/Textarea';

const schema = z
  .object({
    siteId: z.string().uuid(),
    incomeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    amountPaise: z.number().int().positive(),
    status: z.enum([
      'PENDING',
      'RECEIVED',
      'PARTIALLY_RECEIVED',
    ]),
    receivedPaise: z.number().int().positive().optional(),
    reference: z.string().max(150),
    remarks: z.string().max(500),
  })
  .superRefine((value, context) => {
    if (
      value.status === 'PARTIALLY_RECEIVED' &&
      (!value.receivedPaise ||
        value.receivedPaise >= value.amountPaise)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['receivedPaise'],
        message:
          'Received amount must be more than 0 and less than the total.',
      });
    }

    const today = new Date().toLocaleDateString('en-CA', {
      timeZone: 'Asia/Kolkata',
    });

    if (
      value.status !== 'PENDING' &&
      value.incomeDate > today
    ) {
      context.addIssue({
        code: 'custom',
        path: ['incomeDate'],
        message: 'Date cannot be in the future.',
      });
    }
  });

function todayIst(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function AddIncomePage() {
  const { t } = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const { back, carry } = useReturnTo('/admin/income');

  const [siteId, setSiteId] = useState(
    searchParams.get('siteId') ?? '',
  );
  const [siteSearch, setSiteSearch] = useState('');
  const [date, setDate] = useState(todayIst());
  const [amount, setAmount] = useState<number | null>(null);
  const [status, setStatus] =
    useState<IncomeStatus>('PENDING');
  const [received, setReceived] =
    useState<number | null>(null);
  const [reference, setReference] = useState('');
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');
  const [fieldError, setFieldError] =
    useState<Record<string, string>>({});

  const sites = useQuery({
    queryKey: ['income-site-search', siteSearch],
    queryFn: () =>
      api.getList<SiteDto>('/sites', {
        q: siteSearch,
        page: 1,
        pageSize: 20,
      }),
  });

  const selected = useQuery({
    queryKey: ['income-selected-site', siteId],
    queryFn: () => api.get<SiteDto>(`/sites/${siteId}`),
    enabled:
      Boolean(siteId) &&
      !(sites.data?.data.some((site) => site.id === siteId)),
  });

  const siteItems = useMemo(() => {
    const all = sites.data?.data ?? [];

    return selected.data &&
      !all.some((site) => site.id === selected.data?.id)
      ? [selected.data, ...all]
      : all;
  }, [sites.data, selected.data]);

  const mutation = useMutation({
    mutationFn: () => {
      const payload = {
        siteId,
        incomeDate: date,
        amountPaise: amount,
        status,
        ...(status === 'PARTIALLY_RECEIVED'
          ? { receivedPaise: received ?? undefined }
          : {}),
        ...(reference.trim()
          ? { reference: reference.trim() }
          : {}),
        ...(remarks.trim()
          ? { remarks: remarks.trim() }
          : {}),
      };

      return api.post<IncomeListItem>('/income', payload);
    },

    onSuccess: async (row) => {
      await invalidate(
        queryClient,
        'income',
        'sites',
        'dashboard',
      );

      // replace: Back from the details must not reopen this (already saved) form.
      navigate(carry(`/admin/income/${row.id}`), { replace: true });
    },

    onError: (e) =>
      setError(
        e instanceof Error
          ? e.message
          : t('incomeAdd.error'),
      ),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setFieldError({});

    const parsed = schema.safeParse({
      siteId,
      incomeDate: date,
      amountPaise: amount ?? undefined,
      status,
      receivedPaise: received ?? undefined,
      reference: reference.trim(),
      remarks: remarks.trim(),
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};

      for (const issue of parsed.error.issues) {
        next[String(issue.path[0])] = issue.message;
      }

      setFieldError(next);
      return;
    }

    mutation.mutate();
  }

  useEffect(() => {
    if (status !== 'PARTIALLY_RECEIVED') {
      setReceived(null);
    }
  }, [status]);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        title={t('incomeAdd.title')}
        backTo={back}
      />

      <form
        onSubmit={submit}
        className="space-y-4 rounded-lg border border-line bg-surface p-4"
      >
        <FormField
          label={t('incomeAdd.site')}
          required
        >
          <SearchSelect<SiteDto>
            value={siteId || null}
            onChange={(id) => setSiteId(id ?? '')}
            items={siteItems}
            getId={(site) => site.id}
            getLabel={(site) => site.name}
            getSublabel={(site) => site.clientName}
            onSearch={setSiteSearch}
            loading={sites.isLoading}
            placeholder={t('incomeAdd.site')}
            emptyText={t('incomeAdd.noResults')}
          />
        </FormField>

        <FormField
          label={t('incomeAdd.date')}
          required
          error={fieldError.incomeDate}
        >
          <DateInput
            value={date}
            max={
              status === 'PENDING'
                ? undefined
                : todayIst()
            }
            onChange={setDate}
          />
        </FormField>

        <FormField
          label={t('incomeAdd.amount')}
          required
          error={fieldError.amountPaise}
        >
          <MoneyInput
            value={amount}
            onChange={setAmount}
          />
        </FormField>

        <FormField
          label={t('incomeAdd.status')}
          hint={[
            t('incomeAdd.statusHelp.pending'),
            t('incomeAdd.statusHelp.received'),
            t('incomeAdd.statusHelp.partial'),
          ].join(' · ')}
        >
          <Select
            value={status}
            onChange={(value) =>
              setStatus(value as IncomeStatus)
            }
            options={[
              {
                value: 'PENDING',
                label: t('status.PENDING'),
              },
              {
                value: 'RECEIVED',
                label: t('status.RECEIVED'),
              },
              {
                value: 'PARTIALLY_RECEIVED',
                label: t('status.PARTIALLY_RECEIVED'),
              },
            ]}
          />
        </FormField>

        {status === 'PARTIALLY_RECEIVED' && (
          <FormField
            label={t('incomeAdd.received')}
            required
            error={fieldError.receivedPaise}
          >
            <MoneyInput
              value={received}
              onChange={setReceived}
            />
          </FormField>
        )}

        <FormField
          label={t('incomeAdd.reference')}
          hint={t('incomeAdd.referenceHint')}
        >
          <TextInput
            maxLength={150}
            value={reference}
            onChange={(event) =>
              setReference(event.target.value)
            }
          />
        </FormField>

        <FormField label={t('incomeAdd.remarks')}>
          <Textarea
            maxLength={500}
            rows={3}
            value={remarks}
            onChange={(event) =>
              setRemarks(event.target.value)
            }
          />
        </FormField>

        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => navigate(back)}
          >
            {t('common.cancel')}
          </Button>

          <Button
            type="submit"
            loading={mutation.isPending}
          >
            {t('incomeAdd.save')}
          </Button>
        </div>
      </form>
    </div>
  );
}