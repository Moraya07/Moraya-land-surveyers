
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { withReturnTo } from '../../../lib/returnTo';

import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type { AuditItem, ExpenseListItem, IncomeListItem, ListMeta, SiteDto, SiteStatus, SiteSummary, WorkEntryListItem } from '../../../api/types';
import { useAuth } from '../../../api/session';
import { DateText } from '../../../components/data/DateText';
import { KeyValueList } from '../../../components/data/KeyValueList';
import { Money } from '../../../components/data/Money';
import { PageHeader } from '../../../components/data/PageHeader';
import { Pagination } from '../../../components/data/Pagination';
import { ResponsiveList, type ResponsiveColumn } from '../../../components/data/ResponsiveList';
import { useWorkBulkReview } from '../../../components/work/useWorkBulkReview';
import { Section } from '../../../components/data/Section';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { SummaryStrip } from '../../../components/data/SummaryStrip';
import { Tabs } from '../../../components/data/Tabs';
import { ActionMenu } from '../../../components/ui/ActionMenu';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { FormField } from '../../../components/ui/fields/FormField';
import { MoneyInput } from '../../../components/ui/fields/MoneyInput';
import { Select } from '../../../components/ui/fields/Select';
import { TextInput } from '../../../components/ui/fields/TextInput';
import { Textarea } from '../../../components/ui/fields/Textarea';
import { useT } from '../../../i18n';
import { formatDateTime } from '../../../lib/format';
import { useToast } from '../../../components/ui/Toast';

const PAGE_SIZE = 25;
type TabKey = 'overview' | 'work' | 'expenses' | 'income' | 'reports' | 'activity';

export function SiteDetailsPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { t } = useT();
  const { can } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>('overview');
  const [page, setPage] = useState(1);
  const [workStatus, setWorkStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [editValues, setEditValues] = useState({
    name: '',
    location: '',
    clientName: '',
    siteDate: '',
    defaultRatePaise: null as number | null,
  });
  const [clearRate, setClearRate] = useState(false);
  const [targetStatus, setTargetStatus] = useState<SiteStatus>('INACTIVE');
  const [reason, setReason] = useState('');
  const [dialogError, setDialogError] = useState('');

  const siteQuery = useQuery({
    queryKey: ['sites', 'detail', id],
    queryFn: () => api.get<SiteDto>(`/sites/${id}`),
    enabled: Boolean(id),
  });
  const site = siteQuery.data;
  const canViewWork = can('work_expense_view') || can('verification');
  const canViewIncome = can('income_management');
  const canViewReports = can('report_view');

  const summaryQuery = useQuery({
    queryKey: ['sites', 'summary', id],
    queryFn: () => api.get<SiteSummary>(`/sites/${id}/summary`),
    enabled: Boolean(id) && tab === 'overview',
  });

  const relatedQuery = useMemo(
    () => ({
      page,
      pageSize: PAGE_SIZE,
      ...(workStatus !== 'all' ? { status: workStatus } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    }),
    [page, workStatus, from, to],
  );

  const workQuery = useQuery({
    queryKey: ['sites', 'work', id, relatedQuery],
    queryFn: () => api.getList<WorkEntryListItem>(`/sites/${id}/work`, relatedQuery),
    enabled: Boolean(id) && tab === 'work' && canViewWork,
  });

  // Approve, request changes or reject many pending entries of this site.
  const review = useWorkBulkReview({ resetKey: JSON.stringify([id, relatedQuery]) });
  const workRows = workQuery.data?.data ?? [];

  const expenseQuery = useQuery({
    queryKey: ['sites', 'expenses', id, page],
    queryFn: () => api.getList<ExpenseListItem>(`/sites/${id}/expenses`, {
      page,
      pageSize: PAGE_SIZE,
    }),
    enabled: Boolean(id) && tab === 'expenses' && canViewWork,
  });

  const incomeQuery = useQuery({
    queryKey: ['sites', 'income', id, page],
    queryFn: () => api.getList<IncomeListItem>(`/sites/${id}/income`, {
      page,
      pageSize: PAGE_SIZE,
    }),
    enabled: Boolean(id) && tab === 'income' && canViewIncome,
  });

  const historyQuery = useQuery({
    queryKey: ['sites', 'history', id, page],
    queryFn: () => api.getList<AuditItem>(`/sites/${id}/history`, {
      page,
      pageSize: PAGE_SIZE,
    }),
    enabled: Boolean(id) && tab === 'activity',
  });

  const updateMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      api.patch<SiteDto>(`/sites/${id}`, payload),
    onSuccess: async () => {
      await invalidate(queryClient, 'sites');
      setEditOpen(false);
      toast.success(t('siteDetails.updated'));
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : t('errors.generic')),
  });

  const statusMutation = useMutation({
    mutationFn: (payload: { status: SiteStatus; reason?: string }) =>
      api.post<SiteDto>(`/sites/${id}/status`, payload),
    onSuccess: async () => {
      await invalidate(queryClient, 'sites');
      setStatusOpen(false);
      setReason('');
      setDialogError('');
      toast.success(t('siteDetails.statusUpdated'));
    },
    onError: (error) =>
      setDialogError(error instanceof Error ? error.message : t('errors.generic')),
  });

  function openEdit() {
    if (!site) return;

    setEditValues({
      name: site.name,
      location: site.location,
      clientName: site.clientName,
      siteDate: site.siteDate,
      defaultRatePaise: site.defaultRatePaise,
    });
    setClearRate(false);
    setDialogError('');
    setEditOpen(true);
  }

  function saveEdit() {
    if (!site) return;

    const payload: Record<string, unknown> = {};

    if (editValues.name.trim() !== site.name) {
      payload.name = editValues.name.trim();
    }
    if (editValues.location.trim() !== site.location) {
      payload.location = editValues.location.trim();
    }
    if (editValues.clientName.trim() !== site.clientName) {
      payload.clientName = editValues.clientName.trim();
    }
    if (editValues.siteDate !== site.siteDate) {
      payload.siteDate = editValues.siteDate;
    }
    if (clearRate) {
      payload.defaultRatePaise = null;
    } else if (editValues.defaultRatePaise !== site.defaultRatePaise) {
      payload.defaultRatePaise = editValues.defaultRatePaise;
    }

    if (Object.keys(payload).length === 0) {
      setEditOpen(false);
      return;
    }

    updateMutation.mutate(payload);
  }

  function openStatus() {
    if (!site) return;

    const next = (['ACTIVE', 'COMPLETED', 'INACTIVE'] as SiteStatus[])
      .find((value) => value !== site.status) ?? 'ACTIVE';

    setTargetStatus(next);
    setReason('');
    setDialogError('');
    setStatusOpen(true);
  }

  const reasonRequired =
    targetStatus === 'INACTIVE' ||
    (site?.status === 'COMPLETED' && targetStatus === 'ACTIVE');

  function changeStatus() {
    const trimmed = reason.trim();

    if (reasonRequired && (trimmed.length < 5 || trimmed.length > 300)) return;
    if (trimmed.length > 300) return;

    statusMutation.mutate({
      status: targetStatus,
      ...(trimmed ? { reason: trimmed } : {}),
    });
  }

  const tabs = [
    { key: 'overview', label: t('siteDetails.tabs.overview') },
    { key: 'work', label: t('siteDetails.tabs.work'), hidden: !canViewWork },
    { key: 'expenses', label: t('siteDetails.tabs.expenses'), hidden: !canViewWork },
    { key: 'income', label: t('siteDetails.tabs.income'), hidden: !canViewIncome },
    { key: 'reports', label: t('siteDetails.tabs.reports'), hidden: !canViewReports },
    { key: 'activity', label: t('siteDetails.tabs.activity') },
  ];

  const actions = [
    {
      label: t('siteDetails.actions.edit'),
      onClick: openEdit,
      hidden: !can('site_management'),
    },
    {
      label: t('siteDetails.actions.changeStatus'),
      onClick: openStatus,
      hidden: !can('site_management'),
    },
  ];

  const workColumns: ResponsiveColumn<WorkEntryListItem>[] = [
    {
      key: 'entry',
      header: t('siteDetails.entry'),
      render: (row) => (
        <Link
          className="font-medium text-primary"
          to={withReturnTo(`/admin/work/${row.id}`, `/admin/sites/${id}`)}
          onClick={(event) => event.stopPropagation()}
        >
          {row.entryNo}
        </Link>
      ),
    },
    {
      key: 'date',
      header: t('siteDetails.date'),
      render: (row) => <DateText value={row.workDate} />,
    },
    {
      key: 'surveyor',
      header: t('siteDetails.surveyor'),
      render: (row) => row.surveyor.name,
    },
    {
      key: 'expense',
      header: t('siteDetails.amount'),
      align: 'right',
      render: (row) => <Money paise={row.expense?.amountPaise} />,
    },
    {
      key: 'status',
      header: t('common.status'),
      render: (row) => <StatusBadge kind="verification" status={row.status} />,
    },
  ];

  const expenseColumns: ResponsiveColumn<ExpenseListItem>[] = [
    {
      key: 'no',
      header: t('siteDetails.number'),
      render: (row) => row.expenseNo,
    },
    {
      key: 'date',
      header: t('siteDetails.date'),
      render: (row) => <DateText value={row.expenseDate} />,
    },
    {
      key: 'employee',
      header: t('siteDetails.employee'),
      render: (row) => row.employee.name,
    },
    {
      key: 'amount',
      header: t('siteDetails.amount'),
      align: 'right',
      render: (row) => <Money paise={row.amountPaise} />,
    },
    {
      key: 'status',
      header: t('common.status'),
      render: (row) => <StatusBadge kind="verification" status={row.status} />,
    },
  ];

  const incomeColumns: ResponsiveColumn<IncomeListItem>[] = [
    {
      key: 'no',
      header: t('siteDetails.number'),
      render: (row) => row.incomeNo,
    },
    {
      key: 'date',
      header: t('siteDetails.date'),
      render: (row) => <DateText value={row.incomeDate} />,
    },
    {
      key: 'amount',
      header: t('siteDetails.amount'),
      align: 'right',
      render: (row) => <Money paise={row.amountPaise} />,
    },
    {
      key: 'received',
      header: t('siteDetails.received'),
      align: 'right',
      render: (row) => <Money paise={row.receivedPaise} />,
    },
    {
      key: 'status',
      header: t('common.status'),
      render: (row) => <StatusBadge kind="income" status={row.status} />,
    },
  ];

  if (siteQuery.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 animate-pulse rounded bg-neutral-soft" />
        <div className="h-40 animate-pulse rounded-lg bg-neutral-soft" />
      </div>
    );
  }

  if (siteQuery.isError || !site) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-bad/30 bg-bad-soft p-4 text-sm text-bad"
      >
        {t('siteDetails.loadError')}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={site.name}
        subtitle={`${site.clientName} · ${site.location}`}
        backTo="/admin/sites"
        actions={
          <div className="flex flex-wrap gap-2">
            {can('billing_management') && (
              <Button
                onClick={() => navigate(withReturnTo(
                  `/admin/invoices/new?siteId=${encodeURIComponent(id)}`,
                  `/admin/sites/${id}`,
                ))}
              >
                {t('siteDetails.actions.createInvoice')}
              </Button>
            )}
            {can('income_management') && (
              <Button
                variant="secondary"
                onClick={() => navigate(withReturnTo(
                  `/admin/income/new?siteId=${encodeURIComponent(id)}`,
                  `/admin/sites/${id}`,
                ))}
              >
                {t('siteDetails.actions.addIncome')}
              </Button>
            )}
            <ActionMenu items={actions} />
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge kind="site" status={site.status} />
        {site.statusReason && (
          <p className="text-sm text-muted">{site.statusReason}</p>
        )}
      </div>

      <Tabs
        tabs={tabs}
        value={tab}
        onChange={(value) => {
          setTab(value as TabKey);
          setPage(1);
        }}
        ariaLabel={t('siteDetails.tabsLabel')}
      />

      {tab === 'overview' && (
        <div className="space-y-4">
          {summaryQuery.isPending ? (
            <div className="h-28 animate-pulse rounded-lg bg-neutral-soft" />
          ) : summaryQuery.isError || !summaryQuery.data ? (
            <p role="alert" className="text-sm text-bad">
              {t('siteDetails.loadError')}
            </p>
          ) : (
            <>
              <Section title={t('siteDetails.verified')}>
                <SummaryStrip
                  items={[
                    ...(summaryQuery.data.verified.incomePaise !== null
                      ? [{
                          label: t('siteDetails.income'),
                          value: <Money paise={summaryQuery.data.verified.incomePaise} />,
                          tone: 'ok' as const,
                        }]
                      : []),
                    ...(summaryQuery.data.verified.expensePaise !== null
                      ? [{
                          label: t('siteDetails.expenses'),
                          value: <Money paise={summaryQuery.data.verified.expensePaise} />,
                        }]
                      : []),
                    ...(summaryQuery.data.verified.netBalancePaise !== null
                      ? [{
                          label: t('siteDetails.netBalance'),
                          value: <Money paise={summaryQuery.data.verified.netBalancePaise} strong />,
                          tone: 'ok' as const,
                        }]
                      : []),
                  ]}
                />
              </Section>

              <Section title={t('siteDetails.pending')}>
                <SummaryStrip
                  items={[
                    {
                      label: t('siteDetails.pendingExpenses'),
                      value: summaryQuery.data.pending.expensePaise == null
                        ? null
                        : <Money paise={summaryQuery.data.pending.expensePaise} />,
                      tone: 'warn' as const,
                    },
                    {
                      label: t('siteDetails.pendingWork'),
                      value: summaryQuery.data.pending.workEntries,
                    },
                    {
                      label: t('siteDetails.pendingIncome'),
                      value: summaryQuery.data.pending.incomePaise == null
                        ? null
                        : <Money paise={summaryQuery.data.pending.incomePaise} />,
                      tone: 'warn' as const,
                    },
                  ].filter((item) => item.value !== null)}
                />
              </Section>

              <Section title={t('siteDetails.overview')}>
                <KeyValueList
                  items={[
                    {
                      label: t('siteDetails.verifiedWork'),
                      value: summaryQuery.data.counts.verifiedWorkEntries,
                    },
                    {
                      label: t('siteDetails.visits'),
                      value: summaryQuery.data.counts.visits,
                    },
                    {
                      label: t('siteDetails.invoices'),
                      value: summaryQuery.data.counts.invoices,
                    },
                    {
                      label: t('siteDetails.lastWork'),
                      value: summaryQuery.data.lastWorkDate
                        ? <DateText value={summaryQuery.data.lastWorkDate} />
                        : null,
                    },
                  ]}
                />
                <p className="mt-4 border-t border-line pt-3 text-xs text-muted">
                  {t('siteDetails.formula')}
                </p>
              </Section>
            </>
          )}
        </div>
      )}

      {tab === 'work' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <div className="w-full sm:w-48">
              <Select
                aria-label={t('common.status')}
                value={workStatus}
                onChange={(value) => {
                  setWorkStatus(value);
                  setPage(1);
                }}
                options={[
                  { value: 'all', label: t('common.all') },
                  ...[
                    'PENDING_VERIFICATION',
                    'VERIFIED',
                    'CHANGES_REQUESTED',
                    'REJECTED',
                    'CANCELLED',
                  ].map((value) => ({
                    value,
                    label: t(`status.${value}`),
                  })),
                ]}
              />
            </div>
            <DateInput
              hint={t('picker.fromDate')}
              max={to || undefined}
              value={from}
              onChange={(value) => {
                setFrom(value);
                setPage(1);
              }}
            />
            <DateInput
              hint={t('picker.toDate')}
              min={from || undefined}
              value={to}
              onChange={(value) => {
                setTo(value);
                setPage(1);
              }}
            />
          </div>

          {review.allowed && (
            <div className="flex justify-end">{review.selectButton}</div>
          )}

          <ResponsiveList
            {...review.listProps(workRows)}
            rows={workRows}
            getKey={(row) => row.id}
            columns={workColumns}
            renderCard={(row) => (
              <div className="space-y-2">
                <div className="flex justify-between gap-2">
                  <strong>{row.entryNo}</strong>
                  <StatusBadge kind="verification" status={row.status} />
                </div>
                <DateText value={row.workDate} withTime />
                <p>{row.surveyor.name}</p>
                <Money paise={row.expense?.amountPaise} />
              </div>
            )}
            onRowClick={(row) => navigate(withReturnTo(`/admin/work/${row.id}`, `/admin/sites/${id}`))}
            loading={workQuery.isPending}
            error={workQuery.error}
            onRetry={() => void workQuery.refetch()}
            empty={{ title: t('siteDetails.emptyWork') }}
          />

          <RelatedPagination
            meta={workQuery.data?.meta}
            page={page}
            onChange={setPage}
          />

          {review.panel(workRows)}
        </div>
      )}

      {tab === 'expenses' && (
        <>
          <ResponsiveList
            rows={expenseQuery.data?.data ?? []}
            getKey={(row) => row.id}
            columns={expenseColumns}
            renderCard={(row) => (
              <div className="space-y-2">
                <strong>{row.expenseNo}</strong>
                <p>
                  <DateText value={row.expenseDate} /> · {row.employee.name}
                </p>
                <Money paise={row.amountPaise} />
                <StatusBadge kind="verification" status={row.status} />
              </div>
            )}
            onRowClick={(row) => navigate(withReturnTo(`/admin/expenses/${row.id}`, `/admin/sites/${id}`))}
            loading={expenseQuery.isPending}
            error={expenseQuery.error}
            onRetry={() => void expenseQuery.refetch()}
            empty={{ title: t('siteDetails.emptyExpenses') }}
          />
          <RelatedPagination
            meta={expenseQuery.data?.meta}
            page={page}
            onChange={setPage}
          />
        </>
      )}

      {tab === 'income' && (
        <>
          <ResponsiveList
            rows={incomeQuery.data?.data ?? []}
            getKey={(row) => row.id}
            columns={incomeColumns}
            renderCard={(row) => (
              <div className="space-y-2">
                <strong>{row.incomeNo}</strong>
                <DateText value={row.incomeDate} />
                <div className="flex justify-between">
                  <Money paise={row.amountPaise} />
                  <Money paise={row.receivedPaise} />
                </div>
                <StatusBadge kind="income" status={row.status} />
              </div>
            )}
            onRowClick={(row) => navigate(withReturnTo(`/admin/income/${row.id}`, `/admin/sites/${id}`))}
            loading={incomeQuery.isPending}
            error={incomeQuery.error}
            onRetry={() => void incomeQuery.refetch()}
            empty={{ title: t('siteDetails.emptyIncome') }}
          />
          <RelatedPagination
            meta={incomeQuery.data?.meta}
            page={page}
            onChange={setPage}
          />
        </>
      )}

      {tab === 'reports' && (
        <Section title={t('siteDetails.reports')}>
          <div className="divide-y divide-line">
            {[
              'site-invoice',
              'individual-site-expense',
              ...(canViewIncome
                ? ['individual-site-income', 'site-net-balance']
                : []),
            ].map((key) => (
              <Link
                key={key}
                className="flex min-h-12 items-center justify-between py-3 text-sm text-primary"
                to={`/admin/reports/${key}?siteId=${encodeURIComponent(id)}`}
              >
                {t(`doc.report.${key}`)}
                <span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </Section>
      )}

      {tab === 'activity' && (
        <>
          <Section title={t('siteDetails.activity')}>
            <div className="space-y-4">
              {(historyQuery.data?.data ?? []).map((item) => (
                <div key={item.id} className="border-l-2 border-line pl-4">
                  <p className="text-sm font-medium text-ink">{item.summary}</p>
                  <p className="mt-1 text-xs text-muted">
                    {item.actor?.name ?? t('common.system')} · {formatDateTime(item.createdAt)}
                  </p>
                  {item.reason && (
                    <p className="mt-1 text-sm text-muted">{item.reason}</p>
                  )}
                </div>
              ))}
              {!historyQuery.isPending &&
                !historyQuery.isError &&
                (historyQuery.data?.data.length ?? 0) === 0 && (
                  <p className="text-sm text-muted">{t('siteDetails.emptyActivity')}</p>
                )}
            </div>
          </Section>
          {historyQuery.isError && (
            <p role="alert" className="text-sm text-bad">
              {t('siteDetails.loadError')}
            </p>
          )}
          <RelatedPagination
            meta={historyQuery.data?.meta}
            page={page}
            onChange={setPage}
          />
        </>
      )}

      <Dialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={t('siteDetails.actions.edit')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button loading={updateMutation.isPending} onClick={saveEdit}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <FormField label={t('siteDetails.fields.name')}>
            <TextInput
              value={editValues.name}
              onChange={(event) =>
                setEditValues((current) => ({ ...current, name: event.target.value }))
              }
              maxLength={120}
            />
          </FormField>
          <FormField label={t('siteDetails.fields.location')}>
            <TextInput
              value={editValues.location}
              onChange={(event) =>
                setEditValues((current) => ({ ...current, location: event.target.value }))
              }
              maxLength={150}
            />
          </FormField>
          <FormField label={t('siteDetails.fields.client')}>
            <TextInput
              value={editValues.clientName}
              onChange={(event) =>
                setEditValues((current) => ({ ...current, clientName: event.target.value }))
              }
              maxLength={120}
            />
          </FormField>
          <FormField label={t('siteDetails.fields.siteDate')}>
            <DateInput
              value={editValues.siteDate}
              onChange={(value) =>
                setEditValues((current) => ({ ...current, siteDate: value }))
              }
            />
          </FormField>
          <FormField label={t('siteDetails.fields.rate')}>
            <MoneyInput
              value={editValues.defaultRatePaise}
              onChange={(value) => {
                setEditValues((current) => ({ ...current, defaultRatePaise: value }));
                setClearRate(false);
              }}
            />
            <label className="mt-2 flex items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={clearRate}
                onChange={(event) => setClearRate(event.target.checked)}
              />
              {t('siteDetails.clearRate')}
            </label>
          </FormField>
          {dialogError && (
            <p role="alert" className="text-sm text-bad">{dialogError}</p>
          )}
        </div>
      </Dialog>

      <Dialog
        open={statusOpen}
        onClose={() => setStatusOpen(false)}
        title={t('siteDetails.actions.changeStatus')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setStatusOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              loading={statusMutation.isPending}
              disabled={
                (reasonRequired && reason.trim().length < 5) ||
                (reason.trim().length > 0 && reason.trim().length < 5) ||
                reason.trim().length > 300
              }
              onClick={changeStatus}
            >
              {t('common.save')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <FormField label={t('siteDetails.fields.status')}>
            <Select
              value={targetStatus}
              onChange={(value) => setTargetStatus(value as SiteStatus)}
              options={(['ACTIVE', 'COMPLETED', 'INACTIVE'] as SiteStatus[])
                .filter((value) => value !== site.status)
                .map((value) => ({
                  value,
                  label: t(`status.${value}`),
                }))}
            />
          </FormField>
          <FormField
            label={t('siteDetails.fields.reason')}
            hint={
              reasonRequired
                ? t('siteDetails.reasonRequired')
                : t('siteDetails.reasonOptional')
            }
          >
            <Textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={300}
              rows={3}
            />
          </FormField>
          {dialogError && (
            <p role="alert" className="text-sm text-bad">{dialogError}</p>
          )}
        </div>
      </Dialog>
    </div>
  );
}

function RelatedPagination({
  meta,
  page,
  onChange,
}: {
  meta?: ListMeta;
  page: number;
  onChange: (page: number) => void;
}) {
  if (!meta) return null;

  return (
    <Pagination
      page={meta.page || page}
      pageSize={meta.pageSize}
      total={meta.total}
      onChange={onChange}
    />
  );
}
