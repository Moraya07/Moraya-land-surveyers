
import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet } from 'lucide-react';
import { api } from '../../../api/client';
import { friendlyError } from '../../../api/errors';
import { invalidate } from '../../../api/invalidate';
import type { InvoiceDto, PaymentDto, PaymentMode } from '../../../api/types';
import { useAuth } from '../../../api/session';
import { useT } from '../../../i18n';
import { formatDate, formatMoney, todayISO } from '../../../lib/format';
import { useReturnTo } from '../../../lib/returnTo';
import { PageHeader } from '../../../components/data/PageHeader';
import { KeyValueList } from '../../../components/data/KeyValueList';
import { Money } from '../../../components/data/Money';
import { DateText } from '../../../components/data/DateText';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { ResponsiveList } from '../../../components/data/ResponsiveList';
import { Section } from '../../../components/data/Section';
import { Tabs } from '../../../components/data/Tabs';
import { ErrorState, SkeletonBlock } from '../../../components/data/States';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Dialog } from '../../../components/ui/Dialog';
import { ReasonDialog } from '../../../components/ui/ReasonDialog';
import { EmailShareDialog } from '../../../components/doc/EmailShareDialog';
import { useInvoiceExcel } from '../../../components/doc/useInvoiceExcel';
import { FormField } from '../../../components/ui/fields/FormField';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { MoneyInput } from '../../../components/ui/fields/MoneyInput';
import { Select } from '../../../components/ui/fields/Select';
import { TextInput } from '../../../components/ui/fields/TextInput';
import { useToast } from '../../../components/ui/Toast';

const PAYMENT_MODES: PaymentMode[] = ['CASH', 'BANK_TRANSFER', 'UPI', 'CHEQUE', 'OTHER'];

type InvoiceTab = 'details' | 'payments';

interface PaymentMutationResult {
  payment: PaymentDto;
  invoice: {
    id: string;
    status: string;
    paidPaise: number;
    outstandingPaise: number;
  };
}

function getError(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function InvoiceDetailsPage() {
  const { t, lang } = useT();
  const { can } = useAuth();
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { back, carry } = useReturnTo('/admin/invoices');
  const queryClient = useQueryClient();
  const toast = useToast();
  const canManage = can('billing_management');
  const excel = useInvoiceExcel();

  const [tab, setTab] = useState<InvoiceTab>('details');
  const [issueOpen, setIssueOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [paymentToCancel, setPaymentToCancel] = useState<PaymentDto | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<number | null>(null);
  const [paymentDate, setPaymentDate] = useState(todayISO());
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CASH');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentFormError, setPaymentFormError] = useState('');

  const invoiceQuery = useQuery({
    queryKey: ['invoices', 'detail', id],
    queryFn: () => api.get<InvoiceDto>(`/invoices/${id}`),
    enabled: Boolean(id),
  });
  const invoice = invoiceQuery.data;

  const paymentsQuery = useQuery({
    queryKey: ['invoices', 'payments', id],
    queryFn: () => api.get<PaymentDto[]>(`/invoices/${id}/payments`),
    enabled: Boolean(id) && tab === 'payments',
  });

  async function refreshInvoiceData() {
    await invalidate(queryClient, 'invoices', 'income', 'sites', 'dashboard');
    await Promise.all([
      invoiceQuery.refetch(),
      ...(tab === 'payments' ? [paymentsQuery.refetch()] : []),
    ]);
  }

  const issueMutation = useMutation({
    mutationFn: () => api.post<InvoiceDto>(`/invoices/${id}/issue`, {}),
    onSuccess: async () => {
      setIssueOpen(false);
      toast.success(t('invoiceDetails.issue.success'));
      await refreshInvoiceData();
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (reason: string) => api.post<InvoiceDto>(`/invoices/${id}/cancel`, { reason }),
    onSuccess: async () => {
      setCancelOpen(false);
      toast.success(t('invoiceDetails.cancel.success'));
      await refreshInvoiceData();
    },
  });

  const paymentMutation = useMutation({
    mutationFn: (body: { amountPaise: number; paymentDate: string; mode: PaymentMode; reference?: string }) =>
      api.post<PaymentMutationResult>(`/invoices/${id}/payments`, body),
    onSuccess: async () => {
      setPaymentOpen(false);
      setPaymentFormError('');
      toast.success(t('invoiceDetails.paymentDialog.success'));
      await refreshInvoiceData();
    },
  });

  const cancelPaymentMutation = useMutation({
    mutationFn: ({ paymentId, reason }: { paymentId: string; reason: string }) =>
      api.post<PaymentMutationResult>(`/invoices/${id}/payments/${paymentId}/cancel`, { reason }),
    onSuccess: async () => {
      setPaymentToCancel(null);
      toast.success(t('invoiceDetails.paymentCancel.success'));
      await refreshInvoiceData();
    },
  });

  const itemColumns = useMemo<Array<{ key: string; header: string; align?: 'right'; render: (item: InvoiceDto['items'][number], index: number) => ReactNode }>>(() => [
    { key: 'sr', header: t('invoiceDetails.items.sr'), render: (item: InvoiceDto['items'][number], index: number) => item.lineNo || index + 1 },
    { key: 'description', header: t('invoiceDetails.items.description'), render: (item: InvoiceDto['items'][number]) => item.description },
    { key: 'quantity', header: t('invoiceDetails.items.quantity'), align: 'right' as const, render: (item: InvoiceDto['items'][number]) => item.quantity.toLocaleString(lang === 'mr' ? 'mr-IN' : 'en-IN', { maximumFractionDigits: 2 }) },
    { key: 'unit', header: t('invoiceDetails.items.unit'), render: (item: InvoiceDto['items'][number]) => item.unit },
    { key: 'rate', header: t('invoiceDetails.items.rate'), align: 'right' as const, render: (item: InvoiceDto['items'][number]) => <Money paise={item.ratePaise} /> },
    { key: 'amount', header: t('invoiceDetails.items.amount'), align: 'right' as const, render: (item: InvoiceDto['items'][number]) => <Money paise={item.amountPaise} strong /> },
  ], [lang, t]);

  const paymentColumns = useMemo(() => [
    { key: 'date', header: t('invoiceDetails.payments.date'), render: (payment: PaymentDto) => <DateText value={payment.paymentDate} /> },
    { key: 'amount', header: t('invoiceDetails.payments.amount'), align: 'right' as const, render: (payment: PaymentDto) => <Money paise={payment.amountPaise} strong /> },
    { key: 'mode', header: t('invoiceDetails.payments.mode'), render: (payment: PaymentDto) => t(`paymentMode.${payment.mode}`) },
    { key: 'reference', header: t('invoiceDetails.payments.reference'), render: (payment: PaymentDto) => payment.reference || '—' },
    { key: 'income', header: t('invoiceDetails.payments.incomeNo'), render: (payment: PaymentDto) => payment.incomeNo || '—' },
    { key: 'status', header: t('common.status'), render: (payment: PaymentDto) => <StatusBadge kind="payment" status={payment.status} /> },
    { key: 'action', header: t('common.actions'), render: (payment: PaymentDto) => payment.status === 'ACTIVE' && canManage
      ? <Button size="sm" variant="danger" onClick={() => setPaymentToCancel(payment)}>{t('invoiceDetails.payments.cancel')}</Button>
      : <span className="text-muted">—</span> },
  ], [canManage, t]);

  if (invoiceQuery.isLoading) {
    return <div className="space-y-4"><SkeletonBlock h="h-8" w="w-1/2" /><SkeletonBlock h="h-40" /><SkeletonBlock h="h-52" /></div>;
  }
  if (invoiceQuery.error || !invoice) {
    return <ErrorState error={invoiceQuery.error ?? new Error(t('invoiceDetails.notFound'))} onRetry={() => void invoiceQuery.refetch()} />;
  }

  const isDraft = invoice.status === 'DRAFT';
  const isCancelled = invoice.status === 'CANCELLED';
  const isIssued = invoice.status === 'ISSUED' || invoice.status === 'PARTIALLY_PAID' || invoice.status === 'PAID';
  const canRecordPayment = (invoice.status === 'ISSUED' || invoice.status === 'PARTIALLY_PAID') && invoice.outstandingPaise > 0;
  const invoiceLabel = invoice.invoiceNo ?? t('invoiceDetails.draft');
  const emailSubject = t('invoiceDetails.emailSubject', { no: invoiceLabel });
  const emailBody = t('invoiceDetails.emailBody', { no: invoiceLabel, amount: formatMoney(invoice.totalPaise) });

  function openPaymentDialog() {
    setPaymentAmount(invoice?.outstandingPaise ?? null);
    setPaymentDate(todayISO());
    setPaymentMode('CASH');
    setPaymentReference('');
    setPaymentFormError('');
    setPaymentOpen(true);
  }

  function submitPayment() {
    setPaymentFormError('');
    if (paymentAmount === null || !Number.isSafeInteger(paymentAmount) || paymentAmount <= 0) {
      setPaymentFormError(t('invoiceDetails.paymentDialog.amountRequired'));
      return;
    }
    if (!invoice || paymentAmount > invoice.outstandingPaise) {
      setPaymentFormError(t('invoiceDetails.paymentDialog.tooMuch'));
      return;
    }
    if (!paymentDate || paymentDate > todayISO()) {
      setPaymentFormError(t('invoiceDetails.paymentDialog.dateValidation'));
      return;
    }
    paymentMutation.mutate({
      amountPaise: paymentAmount,
      paymentDate,
      mode: paymentMode,
      ...(paymentReference.trim() ? { reference: paymentReference.trim() } : {}),
    });
  }

  const detailValues = [
    { label: t('invoiceDetails.fields.client'), value: invoice.clientName },
    { label: t('invoiceDetails.fields.site'), value: `${invoice.site.name} · ${invoice.site.location}` },
    { label: t('invoiceDetails.fields.invoiceDate'), value: <DateText value={invoice.invoiceDate} /> },
    { label: t('invoiceDetails.fields.period'), value: invoice.periodFrom || invoice.periodTo
      ? `${invoice.periodFrom ? formatDate(invoice.periodFrom) : '—'} – ${invoice.periodTo ? formatDate(invoice.periodTo) : '—'}`
      : '—' },
    { label: t('invoiceDetails.fields.remarks'), value: invoice.remarks },
    { label: t('invoiceDetails.fields.amountInWords'), value: invoice.amountInWords },
  ];

  const actions: ReactNode = (
    <>
      {isDraft && canManage && <Button variant="secondary" onClick={() => navigate(carry(`/admin/invoices/${id}/edit`))}>{t('invoiceDetails.actions.edit')}</Button>}
      {(isDraft || isCancelled) && canManage && <Button variant="secondary" onClick={() => navigate(carry(`/admin/invoices/${id}/print`))}>{t('invoiceDetails.actions.preview')}</Button>}
      {isDraft && canManage && <Button onClick={() => setIssueOpen(true)}>{t('invoiceDetails.actions.issue')}</Button>}
      {isDraft && canManage && <Button variant="danger" onClick={() => setCancelOpen(true)}>{t('invoiceDetails.actions.cancel')}</Button>}
      {isIssued && canManage && <Button variant="secondary" onClick={() => navigate(carry(`/admin/invoices/${id}/print`))}>{t('invoiceDetails.actions.print')}</Button>}
      {canManage && <Button variant="secondary" leftIcon={<FileSpreadsheet size={16} aria-hidden="true" />} loading={excel.busyId === id} disabled={excel.busyId === id} onClick={() => void excel.download(id)}>{t('doc.downloadExcel')}</Button>}
      {isIssued && canManage && <Button variant="secondary" onClick={() => setEmailOpen(true)}>{t('invoiceDetails.actions.email')}</Button>}
      {canRecordPayment && canManage && <Button onClick={openPaymentDialog}>{t('invoiceDetails.actions.recordPayment')}</Button>}
      {isIssued && canManage && <Button variant="danger" disabled={invoice.paidPaise > 0} onClick={() => setCancelOpen(true)}>{t('invoiceDetails.actions.cancel')}</Button>}
    </>
  );

  return (
    <div className="space-y-5">
      <PageHeader title={invoiceLabel} subtitle={invoice.site.name} backTo={back} actions={actions} />

      {isCancelled && invoice.cancelReason && (
        <div role="status" className="rounded-lg border border-bad/30 bg-bad-soft px-4 py-3 text-sm text-bad">
          <strong>{t('invoiceDetails.cancelledBanner')}</strong> {invoice.cancelReason}
        </div>
      )}
      {isIssued && invoice.paidPaise > 0 && (
        <p className="text-xs text-muted">{t('invoiceDetails.cancelPaymentFirst')}</p>
      )}

      <section className="rounded-lg border border-line bg-surface p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-muted">{t('invoiceDetails.fields.invoiceTotal')}</p>
            <p className="mt-1 text-2xl font-semibold tabular"><Money paise={invoice.totalPaise} /></p>
          </div>
          <StatusBadge kind="invoice" status={invoice.status} />
        </div>
        {isIssued && <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 sm:grid-cols-3">
          <div><p className="text-xs text-muted">{t('invoiceDetails.fields.paid')}</p><Money paise={invoice.paidPaise} /></div>
          <div><p className="text-xs text-muted">{t('invoiceDetails.fields.outstanding')}</p><Money paise={invoice.outstandingPaise} tone={invoice.outstandingPaise > 0 ? 'bad' : 'ok'} /></div>
        </div>}
      </section>

      <Tabs
        value={tab}
        onChange={(value) => setTab(value as InvoiceTab)}
        tabs={[
          { key: 'details', label: t('invoiceDetails.tabs.details') },
          { key: 'payments', label: t('invoiceDetails.tabs.payments'), count: paymentsQuery.data?.length },
        ]}
      />

      {tab === 'details' ? (
        <div className="space-y-5">
          <Section title={t('invoiceDetails.sections.details')}>
            <KeyValueList items={detailValues} />
          </Section>
          <Section title={t('invoiceDetails.sections.items')}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead><tr className="border-b border-line text-muted">
                  {itemColumns.map((column) => <th key={column.key} className={`whitespace-nowrap px-3 py-3 text-xs font-semibold ${'align' in column && column.align === 'right' ? 'text-right' : ''}`}>{column.header}</th>)}
                </tr></thead>
                <tbody>{invoice.items.map((item, index) => <tr key={`${item.lineNo}-${index}`} className="border-b border-line last:border-0">
                  {itemColumns.map((column) => <td key={column.key} className={`px-3 py-3 align-middle text-ink ${'align' in column && column.align === 'right' ? 'whitespace-nowrap text-right tabular' : ''}`}>{column.render(item, index)}</td>)}
                </tr>)}</tbody>
                <tfoot><tr className="border-t border-line font-semibold"><td colSpan={5} className="px-3 py-3 text-right">{t('invoiceDetails.fields.invoiceTotal')}</td><td className="px-3 py-3 text-right tabular"><Money paise={invoice.totalPaise} /></td></tr></tfoot>
              </table>
            </div>
            <p className="mt-3 text-sm text-muted"><strong className="text-ink">{t('invoiceDetails.fields.amountInWords')}:</strong> {invoice.amountInWords || '—'}</p>
          </Section>
          <Section title={t('invoiceDetails.visits.title')}>
            <p className="mb-3 text-xs text-muted">{t('invoiceDetails.visits.count', { n: invoice.visitDates.length })}</p>
            {invoice.visitDates.length > 0 ? <div className="flex flex-wrap gap-2">{invoice.visitDates.map((date) => <span key={date} className="rounded-full border border-line bg-page px-3 py-1.5 text-xs text-ink">{formatDate(date)}</span>)}</div> : <p className="text-sm text-muted">{t('invoiceDetails.visits.empty')}</p>}
          </Section>
        </div>
      ) : (
        <div className="space-y-4">
          <Section title={t('invoiceDetails.payments.title')}>
            <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div><p className="text-xs text-muted">{t('invoiceDetails.fields.invoiceTotal')}</p><Money paise={invoice.totalPaise} strong /></div>
              <div><p className="text-xs text-muted">{t('invoiceDetails.fields.paid')}</p><Money paise={invoice.paidPaise} strong /></div>
              <div><p className="text-xs text-muted">{t('invoiceDetails.fields.outstanding')}</p><Money paise={invoice.outstandingPaise} strong tone={invoice.outstandingPaise > 0 ? 'bad' : 'ok'} /></div>
            </div>
            <ResponsiveList
              rows={paymentsQuery.data ?? []}
              getKey={(payment) => payment.id}
              columns={paymentColumns}
              loading={paymentsQuery.isLoading}
              error={paymentsQuery.error}
              onRetry={() => void paymentsQuery.refetch()}
              empty={{ title: t('invoiceDetails.payments.empty') }}
              renderCard={(payment) => <div className="space-y-3">
                <div className="flex items-start justify-between gap-3"><div><DateText value={payment.paymentDate} /><p className="mt-1 text-sm font-semibold"><Money paise={payment.amountPaise} /></p></div><StatusBadge kind="payment" status={payment.status} /></div>
                <div className="grid grid-cols-2 gap-2 text-xs"><div><span className="block text-muted">{t('invoiceDetails.payments.mode')}</span>{t(`paymentMode.${payment.mode}`)}</div><div><span className="block text-muted">{t('invoiceDetails.payments.incomeNo')}</span>{payment.incomeNo || '—'}</div><div><span className="block text-muted">{t('invoiceDetails.payments.reference')}</span>{payment.reference || '—'}</div></div>
                {payment.status === 'ACTIVE' && canManage && <Button variant="danger" fullWidth onClick={() => setPaymentToCancel(payment)}>{t('invoiceDetails.payments.cancel')}</Button>}
                {payment.cancelReason && <p className="text-xs text-muted">{t('invoiceDetails.payments.cancelReason')}: {payment.cancelReason}</p>}
              </div>}
            />
          </Section>
        </div>
      )}

      {issueMutation.error && <p role="alert" className="text-sm text-bad">{friendlyError(issueMutation.error, t)}</p>}

      <ConfirmDialog
        open={issueOpen}
        title={t('invoiceDetails.issue.title')}
        message={t('invoiceDetails.issue.confirm')}
        confirmLabel={t('invoiceDetails.actions.issue')}
        loading={issueMutation.isPending}
        onConfirm={() => issueMutation.mutate()}
        onClose={() => setIssueOpen(false)}
      />

      <ReasonDialog
        open={cancelOpen}
        title={t('invoiceDetails.cancel.title')}
        message={t('invoiceDetails.cancel.description')}
        label={t('invoiceDetails.cancel.reason')}
        minLength={5}
        maxLength={300}
        confirmLabel={t('invoiceDetails.actions.cancel')}
        danger
        loading={cancelMutation.isPending}
        error={cancelMutation.error ? getError(cancelMutation.error, t('invoiceDetails.error')) : undefined}
        onSubmit={(reason) => cancelMutation.mutate(reason)}
        onClose={() => setCancelOpen(false)}
      />

      <Dialog
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        title={t('invoiceDetails.paymentDialog.title')}
        footer={<>
          <Button variant="secondary" onClick={() => setPaymentOpen(false)} disabled={paymentMutation.isPending}>{t('common.cancel')}</Button>
          <Button onClick={submitPayment} loading={paymentMutation.isPending}>{t('invoiceDetails.paymentDialog.submit')}</Button>
        </>}
      >
        <div className="space-y-4">
          <FormField label={t('invoiceDetails.paymentDialog.amount')} htmlFor="invoice-payment-amount" required>
            <MoneyInput id="invoice-payment-amount" value={paymentAmount} onChange={setPaymentAmount} />
          </FormField>
          <FormField label={t('invoiceDetails.paymentDialog.date')} htmlFor="invoice-payment-date" required>
            <DateInput id="invoice-payment-date" value={paymentDate} onChange={setPaymentDate} max={todayISO()} />
          </FormField>
          <FormField label={t('invoiceDetails.paymentDialog.mode')} htmlFor="invoice-payment-mode" required>
            <Select id="invoice-payment-mode" value={paymentMode} onChange={(value) => setPaymentMode(value as PaymentMode)} options={PAYMENT_MODES.map((mode) => ({ value: mode, label: t(`paymentMode.${mode}`) }))} />
          </FormField>
          <FormField label={t('invoiceDetails.paymentDialog.reference')} htmlFor="invoice-payment-reference">
            <TextInput id="invoice-payment-reference" value={paymentReference} onChange={(event) => setPaymentReference(event.currentTarget.value)} maxLength={120} />
          </FormField>
          {paymentFormError && <p role="alert" className="text-sm text-bad">{paymentFormError}</p>}
          {paymentMutation.error && <p role="alert" className="text-sm text-bad">{friendlyError(paymentMutation.error, t)}</p>}
        </div>
      </Dialog>

      <ReasonDialog
        open={Boolean(paymentToCancel)}
        title={t('invoiceDetails.paymentCancel.title')}
        message={t('invoiceDetails.paymentCancel.description')}
        label={t('invoiceDetails.paymentCancel.reason')}
        minLength={5}
        maxLength={300}
        confirmLabel={t('invoiceDetails.paymentCancel.confirm')}
        danger
        loading={cancelPaymentMutation.isPending}
        error={cancelPaymentMutation.error ? friendlyError(cancelPaymentMutation.error, t) : undefined}
        onSubmit={(reason) => {
          if (paymentToCancel) cancelPaymentMutation.mutate({ paymentId: paymentToCancel.id, reason });
        }}
        onClose={() => setPaymentToCancel(null)}
      />

      <EmailShareDialog
        open={emailOpen}
        onClose={() => setEmailOpen(false)}
        subject={emailSubject}
        body={emailBody}
        fetchPdf={() =>
          api.download(`/invoices/${id}/export`, { format: 'pdf' })
        }
      />

          </div>
  );
}
