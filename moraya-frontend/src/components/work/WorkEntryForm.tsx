import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { ApiError, applyFieldErrors, friendlyError } from '../../api/errors';
import type { ExpenseCategory, WorkEntryDetail } from '../../api/types';
import { useAuth } from '../../api/session';
import { useT } from '../../i18n';
import { todayISO } from '../../lib/format';
import { categoriesOf, sameCategories } from '../../lib/categories';
import { useDebounced } from '../../lib/useDebounced';
import { Button } from '../ui/Button';
import { FormField } from '../ui/fields/FormField';
import { SearchSelect } from '../ui/fields/SearchSelect';
import { DateInput, TimeInput } from '../ui/fields/DateInput';
import { MoneyInput } from '../ui/fields/MoneyInput';
import { MultiChipSelect } from '../ui/fields/MultiChipSelect';
import { TextInput } from '../ui/fields/TextInput';
import { Textarea } from '../ui/fields/Textarea';
import { formatEmployeeCode } from '../../lib/employeeCode';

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
  /**
   * Admin screen: an admin picks who the work is for (themselves or any
   * employee). Only used when creating. Workers never see this.
   */
  adminMode?: boolean;
  /**
   * Admin fixes a pending entry in Approvals. Saves with PATCH
   * /verification/:id/edit and the entry stays pending (no resubmit).
   */
  adminEdit?: boolean;
  onSaved: (
    entry: WorkEntryDetail,
    action: 'submitted' | 'draft' | 'updated',
  ) => void | Promise<void>;
}

interface Values {
  surveyorId: string;
  siteId: string;
  workDate: string;
  workTime: string;
  assistantId: string | null;
  expenseAmount: number | null;
  categories: ExpenseCategory[];
  expenseNote: string;
  remarks: string;
}

const schema = z.object({
  surveyorId: z.string().uuid(),
  siteId: z.string().uuid('Select a site.'),
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  workTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  assistantId: z.string().uuid().nullable(),
  expenseAmount: z.number().int().nullable(),
  categories: z.array(z.enum(['TRAVEL', 'FOOD', 'TRANSPORT', 'OTHER'])),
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

  // An expense needs at least one category.
  if (v.expenseAmount !== null && v.expenseAmount > 0 && v.categories.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['categories'],
      message: 'Select at least one category.',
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

export function WorkEntryForm({ mode, entry, presetSiteId, adminMode = false, adminEdit = false, onSaved }: Props) {
  const { t } = useT();
  const { user } = useAuth();

  const [siteSearch, setSiteSearch] = useState('');
  const debouncedSiteSearch = useDebounced(siteSearch, 300);
  const [formError, setFormError] = useState('');
  const errorRef = useRef<HTMLDivElement | null>(null);

  const sitesQuery = useQuery({
    queryKey: [adminMode ? 'sites' : 'wk', 'sites', 'pick', debouncedSiteSearch],
    // An admin can pick any active site; a worker sees the worker list.
    queryFn: () => api.getList<SitePick>(adminMode ? '/sites' : '/worker/sites', {
      status: 'ACTIVE',
      q: debouncedSiteSearch,
      pageSize: 50,
      page: 1,
    }),
    staleTime: 30_000,
  });

  const presetQuery = useQuery({
    queryKey: [adminMode ? 'sites' : 'wk', 'sites', 'detail', presetSiteId],
    queryFn: () => api.get<SitePick>(
      adminMode ? `/sites/${presetSiteId}` : `/worker/sites/${presetSiteId}`,
    ),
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

  const allEmployees = employeeQuery.data ?? [];

  // Assistants: active workers and sub admins whose "can be assistant" switch
  // is on. The main admin never appears.
  const workerQuery = useQuery({
    queryKey: ['lookup', 'employees', 'assistants'],
    queryFn: () => api.get<EmployeePick[]>('/employees/lookup?forAssistant=true'),
    staleTime: 300_000,
  });
  const workers = workerQuery.data ?? [];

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
      surveyorId: adminEdit && entry ? entry.surveyor.id : user?.employeeId ?? '',
      siteId: entry?.site.id ?? presetSiteId ?? '',
      workDate: entry?.workDate ?? todayISO(),
      workTime: entry?.workTime ?? currentTimeIST(),
      assistantId: entry?.assistant?.id ?? null,
      expenseAmount: entry?.expense?.amountPaise ?? null,
      // Edit: show the categories already saved (old entries have just one).
      categories: categoriesOf(entry?.expense),
      expenseNote: '',
      remarks: entry?.remarks ?? '',
    },
  });

  // A failed save must be seen: the buttons are fixed at the bottom on mobile,
  // so bring the error banner into view.
  useEffect(() => {
    if (formError) {
      errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [formError]);

  const amount = watch('expenseAmount');
  const siteId = watch('siteId');
  const surveyorId = watch('surveyorId');

  // The assistant must be on the allowed list, and not the person the work is
  // for. An old entry may already have someone who is no longer allowed (the
  // main admin, or a person whose switch was turned off); show that person as
  // it is, but saving is blocked until the assistant is changed.
  const legacyAssistant =
    entry?.assistant && !workers.some((w) => w.id === entry.assistant?.id)
      ? {
          id: entry.assistant.id,
          employeeCode: entry.assistant.employeeCode,
          name: entry.assistant.name,
          designation: '',
        }
      : null;
  const assistants = useMemo(() => {
    const rows = workers.filter((e) => e.id !== surveyorId);
    return legacyAssistant && workerQuery.isSuccess
      ? [legacyAssistant, ...rows]
      : rows;
  }, [workers, surveyorId, legacyAssistant, workerQuery.isSuccess]);
  // Admin picker: the admin themselves first, marked "(You)".
  const surveyors = useMemo(() => {
    const me = user?.employeeId;
    return [...allEmployees].sort((a, b) =>
      a.id === me ? -1 : b.id === me ? 1 : 0,
    );
  }, [allEmployees, user?.employeeId]);

  useEffect(() => {
    if (presetQuery.data && presetSiteId && !entry) {
      setValue('siteId', presetQuery.data.id);
    }
  }, [presetQuery.data, presetSiteId, entry, setValue]);

  const siteError = errors.siteId?.message;
  const dateError = errors.workDate?.message;

  async function submit(values: Values, asDraft: boolean) {
    setFormError('');

    // The server checks this too; stop here so the user sees it at the field.
    if (
      values.assistantId &&
      workerQuery.isSuccess &&
      !workers.some((w) => w.id === values.assistantId)
    ) {
      setError('assistantId', {
        type: 'validate',
        message: t('wAdd.assistantNotWorker'),
      });
      return;
    }

    const expense =
      values.expenseAmount === null
        ? mode === 'edit' && entry?.expense
          ? null
          : undefined
        : {
            amountPaise: values.expenseAmount,
            categories: values.categories,
            ...(values.expenseNote.trim()
              ? { remarks: values.expenseNote.trim() }
              : {}),
          };

    const body = {
      ...(adminMode && mode === 'create' ? { surveyorId: values.surveyorId } : {}),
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

        if (adminEdit && values.surveyorId !== entry.surveyor.id) patch.surveyorId = values.surveyorId;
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
            !sameCategories(values.categories, categoriesOf(initialExpense)) ||
            values.expenseNote.trim() !== ''
          )
        ) {
          patch.expense = expense;
        }

        if (adminEdit) {
          // Admin edit: the entry stays pending; it is approved separately.
          result = Object.keys(patch).length
            ? await api.patch<WorkEntryDetail>(`/verification/${entry.id}/edit`, patch)
            : entry;
          await onSaved(result, 'updated');
          return;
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
      if (error instanceof ApiError && error.fieldErrors?.assistantId) {
        setError('assistantId', {
          type: 'server',
          message: t('wAdd.assistantNotWorker'),
        });
        return;
      }

      const mapped = applyFieldErrors<Values>(
        error,
        setError,
        {
          'expense.amountPaise': 'expenseAmount',
          'expense.categories': 'categories',
        },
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
        <div ref={errorRef} role="alert" className="rounded border border-bad bg-bad-soft px-3 py-3 text-sm text-bad">
          {formError}
        </div>
      )}

      {adminMode && (mode === 'create' || adminEdit) && (
        <FormField
          label={t('wAdd.worker')}
          htmlFor="work-worker"
          required
          hint={t('wAdd.workerHint')}
          error={errors.surveyorId?.message}
        >
          <Controller
            control={control}
            name="surveyorId"
            render={({ field }) => (
              <SearchSelect<EmployeePick>
                id="work-worker"
                value={field.value || null}
                onChange={(id) => {
                  field.onChange(id ?? user?.employeeId ?? '');
                  // The new person cannot also be their own assistant.
                  if (id && id === watch('assistantId')) {
                    setValue('assistantId', null, { shouldDirty: true });
                  }
                }}
                items={surveyors}
                getId={(e) => e.id}
                getLabel={(e) => (e.id === user?.employeeId ? `${e.name} ${t('wAdd.you')}` : e.name)}
                getSublabel={(e) => `${formatEmployeeCode(e.employeeCode)} · ${e.designation}`}
                loading={employeeQuery.isLoading}
                placeholder={t('wAdd.workerPlaceholder')}
                emptyText={t('wAdd.noAssistants')}
              />
            )}
          />
        </FormField>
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
              items={assistants}
              getId={(e) => e.id}
              getLabel={(e) => e.name}
              getSublabel={(e) =>
                e.designation
                  ? `${formatEmployeeCode(e.employeeCode)} · ${e.designation}`
                  : formatEmployeeCode(e.employeeCode)}
              loading={workerQuery.isLoading}
              placeholder={t('wAdd.assistantNone')}
              emptyText={t('wAdd.noAssistants')}
              clearable
            />
          )}
        />
      </FormField>

      <FormField label={adminMode ? t('wAdd.expenseAdmin') : t('wAdd.expense')} htmlFor="work-expense" error={errors.expenseAmount?.message}>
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
          <FormField
            label={t('wAdd.category')}
            htmlFor="work-category"
            required
            hint={t('wAdd.categoryHint')}
            error={
              errors.categories
                ? errors.categories.type === 'server'
                  ? errors.categories.message
                  : t('wAdd.categoryRequired')
                : undefined
            }
          >
            <Controller
              control={control}
              name="categories"
              render={({ field }) => (
                <MultiChipSelect<ExpenseCategory>
                  id="work-category"
                  ariaLabel={t('wAdd.category')}
                  value={field.value}
                  onChange={field.onChange}
                  disabled={isSubmitting}
                  invalid={Boolean(errors.categories)}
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
            {adminEdit
              ? t('wAdd.saveChanges')
              : mode === 'edit'
              ? entry?.status === 'DRAFT'
                ? t('wAdd.submit')
                : t('wAdd.saveResubmit')
              : t('wAdd.submit')}
          </Button>

          {!adminMode && (mode === 'create' || entry?.status === 'DRAFT') && (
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