
import { useMemo, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type { AuditItem, SalaryDto, SalaryStatus } from '../../../api/types';
import { useT } from '../../../i18n';
import { formatDateTime, formatMonth, todayISO } from '../../../lib/format';
import { PageHeader } from '../../../components/data/PageHeader';
import { KeyValueList } from '../../../components/data/KeyValueList';
import { Money } from '../../../components/data/Money';
import { DateText } from '../../../components/data/DateText';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { Section } from '../../../components/data/Section';
import { ErrorState, SkeletonBlock } from '../../../components/data/States';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { ReasonDialog } from '../../../components/ui/ReasonDialog';
import { FormField } from '../../../components/ui/fields/FormField';
import { MoneyInput } from '../../../components/ui/fields/MoneyInput';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { Select } from '../../../components/ui/fields/Select';
import { Textarea } from '../../../components/ui/fields/Textarea';
import { formatEmployeeCode } from '../../../lib/employeeCode';

interface SalaryDetail extends SalaryDto {
  history: AuditItem[];
}

type EditableStatus = Exclude<SalaryStatus, 'CANCELLED'>;

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function SalaryDetailsPage() {
  const { t } = useT();
  const { id = '' } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [amount, setAmount] = useState<number | null>(null);
  const [status, setStatus] = useState<EditableStatus>('PENDING');
  const [paidAmount, setPaidAmount] = useState<number | null>(null);
  const [creditedDate, setCreditedDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [reason, setReason] = useState('');
  const [editError, setEditError] = useState('');

  const detailQuery = useQuery({
    queryKey: ['salary', 'detail', id],
    queryFn: () => api.get<SalaryDetail>(`/salary/${id}`),
    enabled: Boolean(id),
  });

  const salary = detailQuery.data;

  function openEdit() {
    if (!salary) return;

    setAmount(salary.amountPaise);
    setStatus(salary.status === 'CANCELLED' ? 'PENDING' : salary.status);
    setPaidAmount(salary.paidAmountPaise);
    setCreditedDate(salary.creditedDate ?? '');
    setRemarks(salary.remarks ?? '');
    setReason('');
    setEditError('');
    setEditOpen(true);
  }

  const editMutation = useMutation({
    mutationFn: async () => {
      if (!salary || amount === null || amount <= 0) {
        throw new Error(t('salaryDetails.edit.validation'));
      }

      if (
        status === 'PARTIALLY_PAID' &&
        (paidAmount === null || paidAmount <= 0 || paidAmount >= amount)
      ) {
        throw new Error(t('salaryDetails.edit.paidValidation'));
      }

      if (status !== 'PENDING' && (!creditedDate || creditedDate > todayISO())) {
        throw new Error(t('salaryDetails.edit.creditedValidation'));
      }

      const normalizedPaid =
        status === 'PENDING'
          ? 0
          : status === 'PAID'
            ? amount
            : paidAmount ?? 0;

      const normalizedDate = status === 'PENDING' ? null : creditedDate;
      const patch: Record<string, unknown> = {};

      if (amount !== salary.amountPaise) {
        patch.amountPaise = amount;
      }

      if (normalizedPaid !== salary.paidAmountPaise) {
        patch.paidAmountPaise = normalizedPaid;
      }

      if (normalizedDate !== salary.creditedDate) {
        patch.creditedDate = normalizedDate;
      }

      if (status !== salary.status) {
        patch.status = status;
      }

      const nextRemarks = remarks.trim() || null;

      if (nextRemarks !== salary.remarks) {
        patch.remarks = nextRemarks;
      }

      const financialChanged =
        amount !== salary.amountPaise ||
        normalizedPaid !== salary.paidAmountPaise ||
        status !== salary.status;

      if (financialChanged && reason.trim().length < 5) {
        throw new Error(t('salaryDetails.edit.reasonRequired'));
      }

      if (reason.trim()) {
        patch.reason = reason.trim();
      }

      if (Object.keys(patch).length === 0) {
        throw new Error(t('salaryDetails.edit.noChanges'));
      }

      return api.patch<SalaryDto>(`/salary/${id}`, patch);
    },
    onSuccess: async () => {
      await invalidate(queryClient, 'salary', 'dashboard');
      setEditOpen(false);
      await detailQuery.refetch();
    },
    onError: (error) => {
      setEditError(getErrorMessage(error, t('salaryDetails.error')));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (cancelReason: string) =>
      api.post<SalaryDto>(`/salary/${id}/cancel`, {
        reason: cancelReason,
      }),
    onSuccess: async () => {
      await invalidate(queryClient, 'salary', 'dashboard');
      setCancelOpen(false);
      await detailQuery.refetch();
    },
  });

  function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEditError('');
    editMutation.mutate();
  }

  const values = useMemo(
    () =>
      salary
        ? [
            {
              label: t('salaryDetails.fields.designation'),
              value: salary.employee.designation,
            },
            {
              label: t('salaryDetails.fields.month'),
              value: formatMonth(salary.periodMonth),
            },
            {
              label: t('salaryDetails.fields.amount'),
              value: <Money paise={salary.amountPaise} />,
            },
            {
              label: t('salaryDetails.fields.paid'),
              value: <Money paise={salary.paidAmountPaise} />,
            },
            {
              label: t('salaryDetails.fields.pending'),
              value: <Money paise={salary.pendingPaise} />,
            },
            {
              label: t('salaryDetails.fields.credited'),
              value: <DateText value={salary.creditedDate} />,
            },
            {
              label: t('salaryDetails.fields.remarks'),
              value: salary.remarks,
            },
            {
              label: t('salaryDetails.fields.cancelReason'),
              value: salary.cancelReason,
              hidden: salary.status !== 'CANCELLED',
            },
          ]
        : [],
    [salary, t],
  );

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-4">
        <SkeletonBlock h="h-8" w="w-1/2" />
        <SkeletonBlock h="h-40" />
        <SkeletonBlock h="h-32" />
      </div>
    );
  }

  if (detailQuery.error || !salary) {
    return (
      <ErrorState
        error={detailQuery.error ?? new Error(t('salaryDetails.notFound'))}
        onRetry={() => void detailQuery.refetch()}
      />
    );
  }

  const cancelled = salary.status === 'CANCELLED';

  const financialChanged =
    amount !== null &&
    (amount !== salary.amountPaise ||
      (status === 'PENDING'
        ? 0
        : status === 'PAID'
          ? amount
          : paidAmount ?? 0) !== salary.paidAmountPaise ||
      status !== salary.status);

  return (
    <div className="space-y-5">
      <PageHeader
        title={salary.employee.name}
        subtitle={`${formatEmployeeCode(salary.employee.employeeCode)} · ${salary.employee.designation}`}
        backTo="/admin/salary"
        actions={
          <>
            {!cancelled && (
              <Button variant="secondary" onClick={openEdit}>
                {t('salaryDetails.edit.action')}
              </Button>
            )}

            {!cancelled && (
              <Button variant="danger" onClick={() => setCancelOpen(true)}>
                {t('salaryDetails.cancel.action')}
              </Button>
            )}
          </>
        }
      />

      <section className="rounded-lg border border-line bg-surface p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-muted">
              {formatMonth(salary.periodMonth)}
            </p>

            <div className="mt-1 text-2xl font-semibold tabular">
              <Money paise={salary.amountPaise} />
            </div>
          </div>

          <StatusBadge kind="salary" status={salary.status} />
        </div>

        <div className="mt-5 border-t border-line pt-5">
          <KeyValueList items={values} />
        </div>
      </section>

      <Section title={t('salaryDetails.history.title')}>
        {salary.history.length === 0 ? (
          <p className="text-sm text-muted">
            {t('salaryDetails.history.empty')}
          </p>
        ) : (
          <ol className="space-y-4">
            {salary.history.map((item) => (
              <li
                key={item.id}
                className="rounded-lg border border-line bg-surface p-4"
              >
                <p className="text-sm font-medium text-ink">
                  {item.summary}
                </p>

                <p className="mt-1 text-xs text-muted">
                  {item.actor?.name ?? t('salaryDetails.history.system')} ·{' '}
                  {formatDateTime(item.createdAt)}
                </p>

                {item.reason && (
                  <p className="mt-2 whitespace-pre-wrap text-sm text-muted">
                    {t('salaryDetails.history.reason')}: {item.reason}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </Section>

      <Dialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={t('salaryDetails.edit.title')}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setEditOpen(false)}
              disabled={editMutation.isPending}
            >
              {t('common.cancel')}
            </Button>

            <Button
              onClick={() =>
                (document.getElementById('salary-edit-form') as HTMLFormElement | null)?.requestSubmit()
              }
              loading={editMutation.isPending}
            >
              {t('common.save')}
            </Button>
          </>
        }
      >
        <form
          id="salary-edit-form"
          onSubmit={submitEdit}
          className="space-y-4"
          noValidate
        >
          <FormField
            label={t('salaryDetails.fields.amount')}
            htmlFor="salary-edit-amount"
            required
          >
            <MoneyInput
              id="salary-edit-amount"
              value={amount}
              onChange={setAmount}
            />
          </FormField>

          <FormField
            label={t('salaryDetails.fields.status')}
            htmlFor="salary-edit-status"
            required
          >
            <Select
              id="salary-edit-status"
              value={status}
              onChange={(value) => setStatus(value as EditableStatus)}
              options={[
                { value: 'PENDING', label: t('status.PENDING') },
                { value: 'PAID', label: t('status.PAID') },
                {
                  value: 'PARTIALLY_PAID',
                  label: t('status.PARTIALLY_PAID'),
                },
              ]}
            />
          </FormField>

          {status === 'PARTIALLY_PAID' && (
            <FormField
              label={t('salaryDetails.fields.paid')}
              htmlFor="salary-edit-paid"
              required
            >
              <MoneyInput
                id="salary-edit-paid"
                value={paidAmount}
                onChange={setPaidAmount}
              />
            </FormField>
          )}

          {status !== 'PENDING' && (
            <FormField
              label={t('salaryDetails.fields.credited')}
              htmlFor="salary-edit-credited"
              required
            >
              <DateInput
                id="salary-edit-credited"
                value={creditedDate}
                onChange={setCreditedDate}
                max={todayISO()}
              />
            </FormField>
          )}

          <FormField
            label={t('salaryDetails.fields.remarks')}
            htmlFor="salary-edit-remarks"
          >
            <Textarea
              id="salary-edit-remarks"
              value={remarks}
              onChange={(event) => setRemarks(event.currentTarget.value)}
              maxLength={300}
              showCount
              rows={3}
            />
          </FormField>

          <FormField
            label={t('salaryDetails.edit.reason')}
            htmlFor="salary-edit-reason"
            required={financialChanged}
            hint={t('salaryDetails.edit.reasonHint')}
          >
            <Textarea
              id="salary-edit-reason"
              value={reason}
              onChange={(event) => setReason(event.currentTarget.value)}
              maxLength={300}
              showCount
              rows={3}
            />
          </FormField>

          {editError && (
            <p role="alert" className="text-sm text-bad">
              {editError}
            </p>
          )}
        </form>
      </Dialog>

      <ReasonDialog
        open={cancelOpen}
        title={t('salaryDetails.cancel.title')}
        message={t('salaryDetails.cancel.description')}
        label={t('salaryDetails.cancel.reason')}
        minLength={5}
        maxLength={300}
        confirmLabel={t('salaryDetails.cancel.confirm')}
        danger
        loading={cancelMutation.isPending}
        error={
          cancelMutation.error
            ? getErrorMessage(cancelMutation.error, t('salaryDetails.error'))
            : undefined
        }
        onSubmit={(value) => cancelMutation.mutate(value)}
        onClose={() => setCancelOpen(false)}
      />
    </div>
  );
}
