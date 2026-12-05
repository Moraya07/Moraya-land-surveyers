import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { applyFieldErrors, friendlyError } from '../../api/errors';
import type { WorkEntryDetail } from '../../api/types';
import { useAuth } from '../../api/session';
import { useT } from '../../i18n';
import { todayISO } from '../../lib/format';
import { useDebounced } from '../../lib/useDebounced';
import { Button } from '../ui/Button';
import { FormField } from '../ui/fields/FormField';
import { SearchSelect } from '../ui/fields/SearchSelect';
import { DateInput, TimeInput } from '../ui/fields/DateInput';
import { MoneyInput } from '../ui/fields/MoneyInput';
import { SegmentedControl } from '../ui/fields/SegmentedControl';
import { TextInput } from '../ui/fields/TextInput';
import { Textarea } from '../ui/fields/Textarea';

interface SitePick {
  id: string;
  name: string;
  location: string | null;
  clientName: string | null;
  status: string;
}

interface EmployeePick {
  id: string;
  employeeCode: string;
  name: string;
  designation: string;
}

interface Props {
  mode: 'create' | 'edit';
  entry?: WorkEntryDetail;
  presetSiteId?: string;
  onSaved: (
    entry: WorkEntryDetail,
    action: 'submitted' | 'draft' | 'updated',
  ) => void | Promise<void>;
}

interface Values {
  siteId: string;
  workDate: string;
  workTime: string;
  assistantId: string | null;
  expenseAmount: number | null;
  category: 'TRAVEL' | 'FOOD' | 'TRANSPORT' | 'OTHER';
  expenseNote: string;
  remarks: string;
}

const schema = z.object({
  siteId: z.string().uuid('Select a site.'),
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  workTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  assistantId: z.string().uuid().nullable(),
  expenseAmount: z.number().int().nullable(),
  category: z.enum(['TRAVEL', 'FOOD', 'TRANSPORT', 'OTHER']),
  expenseNote: z.string().max(200),
  remarks: z.string().max(500),
}).superRefine((v, ctx) => {
  if (v.expenseAmount !== null && (v.expenseAmount < 1 || v.expenseAmount > 10_000_000)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['expenseAmount'],
      message: 'Amount must be between ₹1 and ₹1,00,000.',
    });
  }

  const now = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date());

  if (v.workDate > todayISO() || (v.workDate === todayISO() && v.workTime > now)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['workDate'],
      message: 'Work date and time cannot be in the future.',
    });
  }
});

function currentTimeIST(): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date());
}

export function WorkEntryForm({ mode, entry, presetSiteId, onSaved }: Props) {
  const { t } = useT();
  const { user } = useAuth();

  const [siteSearch, setSiteSearch] = useState('');
  const debouncedSiteSearch = useDebounced(siteSearch, 300);
  const [formError, setFormError] = useState('');

  const sitesQuery = useQuery({
    queryKey: ['wk', 'sites', 'pick', debouncedSiteSearch],
    queryFn: () => api.getList<SitePick>('/worker/sites', {
      status: 'ACTIVE',
      q: debouncedSiteSearch,
      pageSize: 50,
      page: 1,
    }),
    staleTime: 30_000,
  });

  const presetQuery = useQuery({
    queryKey: ['wk', 'sites', 'detail', presetSiteId],
    queryFn: () => api.get<SitePick>(`/worker/sites/${presetSiteId}`),
    enabled: Boolean(presetSiteId),
  });

  const employeeQuery = useQuery({
    queryKey: ['lookup', 'employees'],
    queryFn: () => api.get<EmployeePick[]>('/employees/lookup'),
    staleTime: 300_000,
  });

  const sites = useMemo(() => {
    const rows = sitesQuery.data?.data ?? [];
    const current = entry
      ? {
          id: entry.site.id,
          name: entry.site.name,
          location: '',
          clientName: entry.site.clientName,
          status: 'INACTIVE',
        }
      : presetQuery.data;

    return current && !rows.some((s) => s.id === current.id)
      ? [current, ...rows]
      : rows;
  }, [sitesQuery.data, entry, presetQuery.data]);

  const employees = (employeeQuery.data ?? []).filter((e) => e.id !== user?.employeeId);

  const {
    control,
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      siteId: entry?.site.id ?? presetSiteId ?? '',
      workDate: entry?.workDate ?? todayISO(),
      workTime: entry?.workTime ?? currentTimeIST(),
      assistantId: entry?.assistant?.id ?? null,
      expenseAmount: entry?.expense?.amountPaise ?? null,
      category: (entry?.expense?.category as Values['category']) ?? 'TRAVEL',
      expenseNote: '',
      remarks: entry?.remarks ?? '',
    },
  });

  const amount = watch('expenseAmount');
  const siteId = watch('siteId');

  useEffect(() => {
    if (presetQuery.data && presetSiteId && !entry) {
      setValue('siteId', presetQuery.data.id);
    }
  }, [presetQuery.data, presetSiteId, entry, setValue]);

  const siteError = errors.siteId?.message;
  const dateError = errors.workDate?.message;

  async function submit(values: Values, asDraft: boolean) {
    setFormError('');

    const expense =
      values.expenseAmount === null
        ? mode === 'edit' && entry?.expense
          ? null
          : undefined
        : {
            amountPaise: values.expenseAmount,
            category: values.category,
            ...(values.expenseNote.trim()
              ? { remarks: values.expenseNote.trim() }
              : {}),
          };

    const body = {
      siteId: values.siteId,
      workDate: values.workDate,
      workTime: values.workTime,
      ...(values.assistantId
        ? { assistantId: values.assistantId }
        : mode === 'edit' && entry?.assistant
          ? { assistantId: null }
          : {}),
      ...(expense !== undefined ? { expense } : {}),
      ...(values.remarks.trim()
        ? { remarks: values.remarks.trim() }
        : { remarks: null }),
    };

    try {
      let result: WorkEntryDetail;

      if (mode === 'create') {
        result = await api.post<WorkEntryDetail>('/worker/work', {
          ...body,
          asDraft,
        });
      } else {
        if (!entry) return;

        const initial = {
          siteId: entry.site.id,
          workDate: entry.workDate,
          workTime: entry.workTime,
          assistantId: entry.assistant?.id ?? null,
          remarks: entry.remarks ?? '',
        };

        const patch: Record<string, unknown> = {};

        if (values.siteId !== initial.siteId) patch.siteId = values.siteId;
        if (values.workDate !== initial.workDate) patch.workDate = values.workDate;
        if (values.workTime !== initial.workTime) patch.workTime = values.workTime;
        if (values.assistantId !== initial.assistantId) patch.assistantId = values.assistantId;
        if (values.remarks.trim() !== initial.remarks) {
          patch.remarks = values.remarks.trim() || null;
        }

        const initialExpense = entry.expense;

        if (values.expenseAmount === null && initialExpense) {
          patch.expense = null;
        } else if (
          values.expenseAmount !== null &&
          (
            !initialExpense ||
            values.expenseAmount !== initialExpense.amountPaise ||
            values.category !== initialExpense.category ||
            values.expenseNote.trim() !== ''
          )
        ) {
          patch.expense = expense;
        }

        result = Object.keys(patch).length
          ? await api.patch<WorkEntryDetail>(`/worker/work/${entry.id}`, patch)
          : entry;

        if (asDraft) {
          await onSaved(result, 'updated');
          return;
        }

        result = await api.post<WorkEntryDetail>(`/worker/work/${entry.id}/submit`, {});
      }

      await onSaved(
        result,
        mode === 'create' ? (asDraft ? 'draft' : 'submitted') : 'submitted',
      );
    } catch (error) {
      const mapped = applyFieldErrors<Values>(
        error,
        setError,
        { 'expense.amountPaise': 'expenseAmount' },
      );

      if (!mapped) setFormError(friendlyError(error, t));
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void handleSubmit((v) => submit(v, false))(event);
      }}
      className="space-y-4 pb-24"
      noValidate
    >
      {formError && (
        <div role="alert" className="rounded border border-bad bg-bad-soft px-3 py-3 text-sm text-bad">
          {formError}
        </div>
      )}

      <FormField label={t('wAdd.site')} htmlFor="work-site" required error={siteError}>
        <SearchSelect<SitePick>
          id="work-site"
          value={siteId || null}
          onChange={(id) => setValue('siteId', id ?? '', { shouldValidate: true, shouldDirty: true })}
          items={sites}
          getId={(s) => s.id}
          getLabel={(s) => s.name}
          getSublabel={(s) => s.clientName ?? undefined}
          onSearch={setSiteSearch}
          loading={sitesQuery.isFetching || presetQuery.isFetching}
          placeholder={t('wAdd.siteSearch')}
          emptyText={t('wAdd.noSites')}
          invalid={Boolean(siteError)}
        />
      </FormField>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField label={t('wAdd.date')} htmlFor="work-date" required error={dateError}>
          <Controller
            control={control}
            name="workDate"
            render={({ field }) => (
              <DateInput
                id="work-date"
                value={field.value}
                onChange={field.onChange}
                max={todayISO()}
                invalid={Boolean(dateError)}
              />
            )}
          />
        </FormField>

        <FormField label={t('wAdd.time')} htmlFor="work-time" required error={errors.workTime?.message}>
          <Controller
            control={control}
            name="workTime"
            render={({ field }) => (
              <TimeInput id="work-time" value={field.value} onChange={field.onChange} />
            )}
          />
        </FormField>
      </div>

      <FormField
        label={t('wAdd.assistant')}
        htmlFor="work-assistant"
        hint={t('wAdd.assistantNone')}
        error={errors.assistantId?.message}
      >
        <Controller
          control={control}
          name="assistantId"
          render={({ field }) => (
            <SearchSelect<EmployeePick>
              id="work-assistant"
              value={field.value}
              onChange={field.onChange}
              items={employees}
              getId={(e) => e.id}
              getLabel={(e) => e.name}
              getSublabel={(e) => `${e.employeeCode} · ${e.designation}`}
              loading={employeeQuery.isLoading}
              placeholder={t('wAdd.assistantNone')}
              emptyText={t('wAdd.noAssistants')}
              clearable
            />
          )}
        />
      </FormField>

      <FormField label={t('wAdd.expense')} htmlFor="work-expense" error={errors.expenseAmount?.message}>
        <Controller
          control={control}
          name="expenseAmount"
          render={({ field }) => (
            <MoneyInput
              id="work-expense"
              value={field.value}
              onChange={field.onChange}
              placeholder="0"
              invalid={Boolean(errors.expenseAmount)}
            />
          )}
        />
      </FormField>

      {amount !== null && amount > 0 && (
        <>
          <FormField label={t('wAdd.category')} htmlFor="work-category">
            <Controller
              control={control}
              name="category"
              render={({ field }) => (
                <SegmentedControl
                  value={field.value}
                  onChange={field.onChange}
                  options={[
                    { value: 'TRAVEL', label: t('category.TRAVEL') },
                    { value: 'FOOD', label: t('category.FOOD') },
                    { value: 'TRANSPORT', label: t('category.TRANSPORT') },
                    { value: 'OTHER', label: t('category.OTHER') },
                  ]}
                />
              )}
            />
          </FormField>

          <FormField label={t('wAdd.expenseNote')} htmlFor="work-expense-note">
            <TextInput id="work-expense-note" maxLength={200} {...register('expenseNote')} />
          </FormField>
        </>
      )}

      <FormField label={t('wAdd.remarks')} htmlFor="work-remarks" error={errors.remarks?.message}>
        <Textarea id="work-remarks" rows={3} maxLength={500} showCount {...register('remarks')} />
      </FormField>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur-xl sm:static sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <div className="mx-auto flex max-w-2xl flex-col gap-2 sm:flex-row sm:justify-end">
          <Button type="submit" size="lg" fullWidth loading={isSubmitting}>
            {mode === 'edit'
              ? entry?.status === 'DRAFT'
                ? t('wAdd.submit')
                : t('wAdd.saveResubmit')
              : t('wAdd.submit')}
          </Button>

          {(mode === 'create' || entry?.status === 'DRAFT') && (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              fullWidth
              disabled={isSubmitting}
              onClick={() => {
                void handleSubmit((v) => submit(v, true))();
              }}
            >
              {mode === 'create' ? t('wAdd.saveDraft') : t('wAdd.saveChanges')}
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}