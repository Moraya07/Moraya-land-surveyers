import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type {
  IncomeListItem,
  IncomeStatus,
} from '../../../api/types';

import { useReturnTo } from '../../../lib/returnTo';
import { useT } from '../../../i18n';
import { PageHeader } from '../../../components/data/PageHeader';
import { KeyValueList } from '../../../components/data/KeyValueList';
import { Money } from '../../../components/data/Money';
import { DateText } from '../../../components/data/DateText';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { ReasonDialog } from '../../../components/ui/ReasonDialog';
import { FormField } from '../../../components/ui/fields/FormField';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { MoneyInput } from '../../../components/ui/fields/MoneyInput';
import { Select } from '../../../components/ui/fields/Select';
import { TextInput } from '../../../components/ui/fields/TextInput';
import { Textarea } from '../../../components/ui/fields/Textarea';

export function IncomeDetailsPage() {
  const { back } = useReturnTo('/admin/income');
  const { id = '' } = useParams();
  const { t } = useT();
  const queryClient = useQueryClient();

  const detail = useQuery({
    queryKey: ['income', 'detail', id],
    queryFn: () => api.get<IncomeListItem>(`/income/${id}`),
    enabled: Boolean(id),
  });

  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [date, setDate] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const [status, setStatus] =
    useState<IncomeStatus>('PENDING');
  const [received, setReceived] =
    useState<number | null>(null);
  const [reference, setReference] = useState('');
  const [remarks, setRemarks] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const row = detail.data;
  const invoiceLinked = Boolean(row?.invoiceId);
  const locked =
    invoiceLinked || row?.status === 'CANCELLED';

  const update = useMutation({
    mutationFn: async () => {
      if (!row) return;

      const body: Record<string, unknown> = {};

      if (date !== row.incomeDate) {
        body.incomeDate = date;
      }

      if (amount !== row.amountPaise) {
        body.amountPaise = amount;
      }

      if (status !== row.status) {
        body.status = status;
      }

      if (
        status === 'PARTIALLY_RECEIVED' &&
        received !== row.receivedPaise
      ) {
        body.receivedPaise = received;
      }

      if (reference !== (row.reference ?? '')) {
        body.reference = reference || null;
      }

      if (remarks !== (row.remarks ?? '')) {
        body.remarks = remarks || null;
      }

      if (
        (amount !== row.amountPaise ||
          received !== row.receivedPaise) &&
        reason.trim()
      ) {
        body.reason = reason.trim();
      }

      return api.patch<IncomeListItem>(
        `/income/${id}`,
        body,
      );
    },

    onSuccess: async () => {
      await invalidate(
        queryClient,
        'income',
        'sites',
        'dashboard',
        'invoices',
      );

      setEditOpen(false);
      await detail.refetch();
    },

    onError: (e) =>
      setError(
        e instanceof Error
          ? e.message
          : t('incomeDetails.error'),
      ),
  });

  const cancel = useMutation({
    mutationFn: (cancelReason: string) =>
      api.post<IncomeListItem>(
        `/income/${id}/cancel`,
        { reason: cancelReason },
      ),

    onSuccess: async () => {
      await invalidate(
        queryClient,
        'income',
        'sites',
        'dashboard',
        'invoices',
      );

      setCancelOpen(false);
      await detail.refetch();
    },

    onError: (e) =>
      setError(
        e instanceof Error
          ? e.message
          : t('incomeDetails.error'),
      ),
  });

  // One tap: the admin received the money (used for visit-rate income).
  const markReceived = useMutation({
    mutationFn: () =>
      api.patch<IncomeListItem>(`/income/${id}`, {
        status: 'RECEIVED',
        incomeDate: new Date().toLocaleDateString('en-CA', {
          timeZone: 'Asia/Kolkata',
        }),
        reason: t('incomeDetails.markReceivedReason'),
      }),

    onSuccess: async () => {
      await invalidate(
        queryClient,
        'income',
        'sites',
        'dashboard',
        'invoices',
      );

      await detail.refetch();
    },

    onError: (e) =>
      setError(
        e instanceof Error
          ? e.message
          : t('incomeDetails.error'),
      ),
  });

  function openEdit() {
    if (!row) return;

    setDate(row.incomeDate);
    setAmount(row.amountPaise);
    setStatus(row.status);
    setReceived(row.receivedPaise);
    setReference(row.reference ?? '');
    setRemarks(row.remarks ?? '');
    setReason('');
    setError('');
    setEditOpen(true);
  }

  if (detail.isLoading) {
    return (
      <div className="p-6 text-sm text-muted">
        {t('common.loading')}
      </div>
    );
  }

  if (detail.error || !row) {
    return (
      <div className="p-6 text-sm text-bad">
        {detail.error instanceof Error
          ? detail.error.message
          : t('incomeDetails.notFound')}
      </div>
    );
  }

  const pending =
    row.status === 'CANCELLED'
      ? null
      : row.amountPaise - row.receivedPaise;

  return (
    <div className="space-y-5">
      <PageHeader
        title={row.incomeNo}
        subtitle={row.siteName}
        backTo={back}
        actions={
          !locked && (
            <>
              {(row.status === 'PENDING' ||
                row.status === 'PARTIALLY_RECEIVED') && (
                <Button
                  loading={markReceived.isPending}
                  onClick={() => {
                    setError('');
                    markReceived.mutate();
                  }}
                >
                  {t('incomeDetails.markReceived')}
                </Button>
              )}

              <Button
                variant="secondary"
                onClick={openEdit}
              >
                {t('common.edit')}
              </Button>

              <Button
                variant="danger"
                onClick={() => {
                  setReason('');
                  setError('');
                  setCancelOpen(true);
                }}
              >
                {t('incomeDetails.cancel.action')}
              </Button>
            </>
          )
        }
      />

      <div className="rounded-lg border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <StatusBadge
            kind="income"
            status={row.status}
          />

          <div className="flex gap-5">
            <div>
              <div className="text-xs text-muted">
                {t('common.amount')}
              </div>
              <Money
                paise={row.amountPaise}
                strong
              />
            </div>

            <div>
              <div className="text-xs text-muted">
                {t('income.received')}
              </div>
              <Money
                paise={row.receivedPaise}
                strong
              />
            </div>
          </div>
        </div>

        {invoiceLinked && (
          <p className="mt-4 rounded-md bg-info-soft p-3 text-sm text-info">
            {t('incomeDetails.banner')}
          </p>
        )}

        {row.workEntryId && (
          <p className="mt-4 rounded-md bg-info-soft p-3 text-sm text-info">
            {t('incomeDetails.visitBanner')}{' '}
            <Link
              className="underline"
              to={`/admin/work/${row.workEntryId}`}
            >
              {t('incomeDetails.viewWork')}
            </Link>
          </p>
        )}

        {error && !editOpen && !cancelOpen && (
          <p role="alert" className="mt-4 text-sm text-bad">
            {error}
          </p>
        )}

        <KeyValueList
          items={[
            {
              label: t('common.site'),
              value: (
                <Link
                  className="text-primary underline"
                  to={`/admin/sites/${row.siteId}`}
                >
                  {row.siteName}
                </Link>
              ),
            },
            {
              label: t('common.client'),
              value: row.clientName,
            },
            {
              label: t('common.date'),
              value: <DateText value={row.incomeDate} />,
            },
            {
              label: t('common.amount'),
              value: <Money paise={row.amountPaise} />,
            },
            {
              label: t('income.received'),
              value: <Money paise={row.receivedPaise} />,
            },
            {
              label: t('incomeDetails.fields.pending'),
              value: <Money paise={pending} />,
            },
            {
              label: t('income.reference'),
              value: row.reference || '—',
            },
            {
              label: t('common.remarks'),
              value: row.remarks || '—',
            },
            ...(row.invoiceId
              ? [
                  {
                    label: t('income.invoice'),
                    value: (
                      <Link
                        className="text-primary underline"
                        to={`/admin/invoices/${row.invoiceId}`}
                      >
                        {row.invoiceNo || row.invoiceId}
                      </Link>
                    ),
                  },
                ]
              : []),
            ...(row.cancelReason
              ? [
                  {
                    label: t('incomeDetails.fields.cancelReason'),
                    value: row.cancelReason,
                  },
                ]
              : []),
          ]}
        />
      </div>

      <Dialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={t('incomeDetails.edit.title')}
      >
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            setError('');

            if (
              !date ||
              !amount ||
              amount <= 0 ||
              (status === 'PARTIALLY_RECEIVED' &&
                (!received ||
                  received <= 0 ||
                  received >= amount))
            ) {
              setError(
                t('incomeDetails.edit.validation'),
              );
              return;
            }

            if (
              (amount !== row.amountPaise ||
                received !== row.receivedPaise) &&
              reason.trim().length < 5
            ) {
              setError(
                t('incomeDetails.edit.reasonRequired'),
              );
              return;
            }

            update.mutate();
          }}
        >
          <FormField label={t('common.date')}>
            <DateInput
              value={date}
              onChange={setDate}
              max={
                status === 'PENDING'
                  ? undefined
                  : new Date().toLocaleDateString(
                      'en-CA',
                      { timeZone: 'Asia/Kolkata' },
                    )
              }
            />
          </FormField>

          <FormField label={t('common.amount')}>
            <MoneyInput
              value={amount}
              onChange={setAmount}
            />
          </FormField>

          <FormField label={t('incomeAdd.status')}>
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
            <FormField label={t('incomeAdd.received')}>
              <MoneyInput
                value={received}
                onChange={setReceived}
              />
            </FormField>
          )}

          <FormField label={t('income.reference')}>
            <TextInput
              maxLength={150}
              value={reference}
              onChange={(event) =>
                setReference(event.target.value)
              }
            />
          </FormField>

          <FormField label={t('common.remarks')}>
            <Textarea
              maxLength={500}
              value={remarks}
              onChange={(event) =>
                setRemarks(event.target.value)
              }
            />
          </FormField>

          <FormField
            label={t('incomeDetails.edit.reason')}
            hint={t('incomeDetails.edit.reasonHint')}
          >
            <Textarea
              minLength={5}
              maxLength={300}
              value={reason}
              onChange={(event) =>
                setReason(event.target.value)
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
              variant="secondary"
              onClick={() => setEditOpen(false)}
            >
              {t('common.cancel')}
            </Button>

            <Button
              type="submit"
              loading={update.isPending}
            >
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Dialog>

      <ReasonDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={t('incomeDetails.cancel.title')}
        message={t('incomeDetails.cancel.description')}
        label={t('incomeDetails.cancel.reason')}
        confirmLabel={t('incomeDetails.cancel.confirm')}
        onSubmit={(value) => cancel.mutate(value)}
        loading={cancel.isPending}
        error={error}
        minLength={5}
        maxLength={300}
        danger
      />
    </div>
  );
}