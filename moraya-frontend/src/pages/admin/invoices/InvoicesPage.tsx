import { MobileFilters } from '../../../components/data/MobileFilters';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet } from 'lucide-react';
import { api } from '../../../api/client';
import { useAuth } from '../../../api/session';
import type { InvoiceListItem, InvoiceStatus, ListMeta, SiteDto } from '../../../api/types';
import { useT } from '../../../i18n';
import { useQueryParams } from '../../../lib/useQueryParams';
import { useDebounced } from '../../../lib/useDebounced';
import { PageHeader } from '../../../components/data/PageHeader';
import { SummaryStrip } from '../../../components/data/SummaryStrip';
import { ResponsiveList } from '../../../components/data/ResponsiveList';
import { Pagination } from '../../../components/data/Pagination';
import { Money } from '../../../components/data/Money';
import { DateText } from '../../../components/data/DateText';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { SearchSelect } from '../../../components/ui/fields/SearchSelect';
import { SiteClientSelect } from '../../../components/ui/fields/SiteClientSelect';
import { Select } from '../../../components/ui/fields/Select';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { TextInput } from '../../../components/ui/fields/TextInput';
import { Button } from '../../../components/ui/Button';
import { ActionMenu } from '../../../components/ui/ActionMenu';
import { useInvoiceExcel } from '../../../components/doc/useInvoiceExcel';
import { invalidate } from '../../../api/invalidate';
import { BulkActionBar } from '../../../components/data/BulkActionBar';
import { BulkResultDialog } from '../../../components/data/BulkResultDialog';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { ReasonDialog } from '../../../components/ui/ReasonDialog';
import { useToast } from '../../../components/ui/Toast';
import { runInChunks, type BulkResult } from '../../../lib/bulk';
import { useSelection } from '../../../lib/useSelection';
import {
  availableActions,
  canSelect,
  planInvoiceBulk,
  skippedAsFailures,
  type InvoiceBulkAction,
} from '../../../lib/invoiceBulk';

const defaults = { q: '', status: '', clientName: '', siteId: '', from: '', to: '', sort: 'invoiceDate:desc', page: '1' };
const PAGE_SIZE = 25;
type InvoiceMeta = Omit<ListMeta, 'totals'> & { totals?: { totalPaise?: number; paidPaise?: number; outstandingPaise?: number } };

export function InvoicesPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const { can } = useAuth();
  const excel = useInvoiceExcel();
  const canManage = can('billing_management');
  const [params, setParams] = useQueryParams(defaults);
  const search = useDebounced(params.q, 300);
  const [siteSearch, setSiteSearch] = useState('');

  const sitesQuery = useQuery({
    queryKey: ['invoices', 'site-search', siteSearch],
    queryFn: () => api.getList<SiteDto>('/sites', { q: siteSearch || undefined, page: 1, pageSize: 20 }),
  });
  const selectedSiteQuery = useQuery({
    queryKey: ['invoices', 'selected-site', params.siteId],
    queryFn: () => api.get<SiteDto>(`/sites/${params.siteId}`),
    enabled: Boolean(params.siteId) && !(sitesQuery.data?.data.some((site) => site.id === params.siteId)),
  });
  const siteItems = useMemo(() => {
    const items = sitesQuery.data?.data ?? [];
    return selectedSiteQuery.data && !items.some((site) => site.id === selectedSiteQuery.data?.id)
      ? [selectedSiteQuery.data, ...items]
      : items;
  }, [sitesQuery.data, selectedSiteQuery.data]);
  const result = useQuery({
    queryKey: ['invoices', 'list', params, search],
    queryFn: () => api.getList<InvoiceListItem>('/invoices', {
      q: search,
      status: params.status,
      clientName: params.clientName,
      siteId: params.siteId,
      from: params.from,
      to: params.to,
      sort: params.sort,
      page: Number(params.page),
      pageSize: PAGE_SIZE,
    }),
  });
  const rows = result.data?.data ?? [];
  const meta = result.data?.meta as InvoiceMeta | undefined;

  const toast = useToast();
  const queryClient = useQueryClient();
  const [selectMode, setSelectMode] = useState(false);
  const [dialog, setDialog] = useState<InvoiceBulkAction | null>(null);
  const [processed, setProcessed] = useState(0);
  const [failures, setFailures] = useState<BulkResult['failed']>([]);
  const [failureTitle, setFailureTitle] = useState('');
  // Names kept from the moment of sending: the list reloads afterwards.
  const [sentNames, setSentNames] = useState(new Map<string, string>());

  // Cleared by itself when the page, sort, a filter or the search changes.
  const selection = useSelection({
    resetKey: JSON.stringify([params, search]),
  });

  const pageIds = rows.filter(canSelect).map((row) => row.id);
  const rowsById = new Map(rows.map((row) => [row.id, row]));
  // In the order the admin ticked them: invoices are numbered in this order.
  const selectedRows = selection.selectedIds.flatMap((id) => {
    const row = rowsById.get(id);
    return row && canSelect(row) ? [row] : [];
  });
  const actions = availableActions(selectedRows);
  const issuePlan = planInvoiceBulk(selectedRows, 'issue');
  const cancelPlan = planInvoiceBulk(selectedRows, 'cancel');

  const bulkMutation = useMutation({
    mutationFn: (input: {
      action: InvoiceBulkAction;
      ids: string[];
      reason?: string;
      skipped: BulkResult['failed'];
    }) =>
      // One chunk after another, so the numbering order is kept.
      runInChunks(
        input.ids,
        (ids) =>
          input.action === 'issue'
            ? api.post<BulkResult>('/invoices/bulk-issue', { ids })
            : api.post<BulkResult>('/invoices/bulk-cancel', { ids, reason: input.reason }),
        { onProgress: setProcessed },
      ),
    onSuccess: async (outcome, input) => {
      selection.clear();
      setSelectMode(false);
      setDialog(null);

      const counts = {
        done: outcome.done.length,
        failed: outcome.failed.length + input.skipped.length,
      };
      const key = input.action === 'issue' ? 'invoices.issueResult' : 'invoices.cancelResult';

      if (counts.failed > 0) {
        toast.error(t(key, counts));
      } else {
        toast.success(t(key, counts));
      }

      setFailureTitle(
        t(input.action === 'issue' ? 'invoices.issueFailed' : 'invoices.cancelFailed'),
      );
      setFailures([...outcome.failed, ...input.skipped]);

      // The same lists the single issue and cancel refresh.
      await invalidate(queryClient, 'invoices', 'income', 'sites', 'dashboard');
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t('errors.generic'));
    },
  });

  const sending = useRef(false);
  sending.current = bulkMutation.isPending;
  const closeDialog = useCallback(() => {
    if (!sending.current) setDialog(null);
  }, []);

  function send(action: InvoiceBulkAction, reason?: string) {
    const plan = action === 'issue' ? issuePlan : cancelPlan;

    setSentNames(
      new Map(
        selectedRows.map((row) => [
          row.id,
          `${row.invoiceNo ?? t('invoices.draft')} · ${row.clientName}`,
        ]),
      ),
    );
    setProcessed(0);
    bulkMutation.mutate({
      action,
      ids: plan.send.map((row) => row.id),
      reason,
      skipped: skippedAsFailures(
        plan.skipped,
        t(action === 'issue' ? 'invoices.skipNotDraft' : 'invoices.skipNotCancellable'),
      ),
    });
  }

  const progress = bulkMutation.isPending
    ? t('invoices.bulkProgress', { done: processed, total: bulkMutation.variables?.ids.length ?? 0 })
    : '';

  // The menu sits inside a clickable row, so its clicks must not open the invoice.
  function rowMenu(row: InvoiceListItem) {
    if (!canManage) return null;
    return (
      <div onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
        <ActionMenu items={[{
          label: excel.busyId === row.id ? `${t('doc.downloadExcel')}…` : t('doc.downloadExcel'),
          icon: <FileSpreadsheet size={16} />,
          onClick: () => { if (excel.busyId !== row.id) void excel.download(row.id); },
        }]} />
      </div>
    );
  }

  const columns = useMemo(() => [
    { key: 'invoiceNo', header: t('invoices.invoiceNo'), render: (row: InvoiceListItem) => <span className={row.status === 'CANCELLED' ? 'opacity-60' : ''}>{row.invoiceNo ?? <span className="text-muted">{t('invoices.draft')}</span>}</span> },
    { key: 'date', header: t('common.date'), render: (row: InvoiceListItem) => <span className={row.status === 'CANCELLED' ? 'opacity-60' : ''}><DateText value={row.invoiceDate} /></span> },
    { key: 'client', header: t('invoices.client'), render: (row: InvoiceListItem) => <span className={row.status === 'CANCELLED' ? 'opacity-60' : ''}>{row.clientName}</span> },
    { key: 'site', header: t('invoices.site'), render: (row: InvoiceListItem) => <div className={row.status === 'CANCELLED' ? 'opacity-60' : ''}>{row.site.name}<div className="text-xs text-muted">{row.site.location}</div></div> },
    { key: 'total', header: t('invoices.total'), align: 'right' as const, render: (row: InvoiceListItem) => <span className={row.status === 'CANCELLED' ? 'opacity-60' : ''}><Money paise={row.totalPaise} /></span> },
    { key: 'paid', header: t('invoices.paid'), align: 'right' as const, render: (row: InvoiceListItem) => <span className={row.status === 'CANCELLED' ? 'opacity-60' : ''}><Money paise={row.paidPaise} /></span> },
    { key: 'outstanding', header: t('invoices.outstanding'), align: 'right' as const, render: (row: InvoiceListItem) => <span className={row.status === 'CANCELLED' ? 'opacity-60' : ''}><Money paise={row.outstandingPaise} tone={row.outstandingPaise > 0 ? 'bad' : 'ok'} /></span> },
    { key: 'status', header: t('common.status'), render: (row: InvoiceListItem) => <span className={row.status === 'CANCELLED' ? 'opacity-60' : ''}><StatusBadge kind="invoice" status={row.status} /></span> },
    { key: 'actions', header: t('common.actions'), minWidth: 70, align: 'right' as const, render: (row: InvoiceListItem) => rowMenu(row) },
  ], [t, excel.busyId, canManage]);

  return (
    <div className={selectMode ? 'space-y-5 pb-32' : 'space-y-5'}>
      <PageHeader fab title={t('invoices.title')} actions={selectMode ? undefined : <Button onClick={() => navigate('/admin/invoices/new')}>{t('invoices.create')}</Button>} />
      <SummaryStrip items={[
        { label: t('invoices.invoiced'), value: <Money paise={meta?.totals?.totalPaise ?? 0} /> },
        { label: t('invoices.received'), value: <Money paise={meta?.totals?.paidPaise ?? 0} />, tone: 'ok' },
        { label: t('invoices.outstanding'), value: <Money paise={meta?.totals?.outstandingPaise ?? 0} />, tone: (meta?.totals?.outstandingPaise ?? 0) > 0 ? 'warn' : 'ok' },
      ]} />
      <MobileFilters active={Boolean(params.q || params.status || params.clientName || params.siteId || params.from || params.to)}>
      <section className="grid grid-cols-1 gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-2 lg:grid-cols-3">
        <TextInput value={params.q} onChange={(event) => setParams({ q: event.currentTarget.value })} placeholder={t('invoices.searchPlaceholder')} />
        <Select value={params.status} onChange={(status) => setParams({ status })} placeholder={t('invoices.allStatuses')} options={(['DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'CANCELLED'] as InvoiceStatus[]).map((value) => ({ value, label: t(`status.${value}`) }))} />
        <SearchSelect<SiteDto>
          value={params.siteId || null}
          onChange={(siteId) => setParams({ siteId: siteId ?? '', clientName: '' })}
          items={siteItems}
          getId={(site) => site.id}
          getLabel={(site) => site.name}
          getSublabel={(site) => `${site.clientName} · ${site.location}`}
          loading={sitesQuery.isLoading}
          onSearch={setSiteSearch}
          placeholder={t('invoices.site')}
          emptyText={t('invoices.noSites')}
          clearable
        />
        <SiteClientSelect siteId={params.siteId} value={params.clientName} onChange={(clientName) => setParams({ clientName })} placeholder={t('invoices.allClients')} />
        <DateInput hint={t('picker.fromDate')} max={params.to || undefined} value={params.from} onChange={(from) => setParams({ from })} aria-label={t('common.from')} />
        <DateInput hint={t('picker.toDate')} min={params.from || undefined} value={params.to} onChange={(to) => setParams({ to })} aria-label={t('common.to')} />
        <Select value={params.sort} onChange={(sort) => setParams({ sort })} options={[
          { value: 'invoiceDate:desc', label: t('invoices.sortNewest') },
          { value: 'invoiceNo:desc', label: t('invoices.sortNumber') },
          { value: 'totalPaise:desc', label: t('invoices.sortHighest') },
        ]} />
      </section>
      </MobileFilters>
      {canManage && (
        <div className="flex justify-end">
          <Button
            variant="secondary"
            onClick={() => {
              setSelectMode((value) => !value);
              selection.clear();
            }}
          >
            {selectMode ? t('common.cancel') : t('invoices.select')}
          </Button>
        </div>
      )}
      <ResponsiveList
        selectable={selectMode}
        selectedKeys={selection.selectedIds}
        onToggle={(id, checked) => selection.toggle(id, checked)}
        onToggleAll={(checked) => {
          if (checked) selection.selectAll(pageIds);
          else selection.clear();
        }}
        isSelectable={canSelect}
        rows={rows}
        getKey={(row) => row.id}
        columns={columns}
        onRowClick={(row) => navigate(`/admin/invoices/${row.id}`)}
        loading={result.isLoading}
        error={result.error}
        onRetry={() => void result.refetch()}
        empty={{ title: t('invoices.empty') }}
        renderCard={(row) => <div className={`space-y-3 ${row.status === 'CANCELLED' ? 'opacity-60' : ''}`}>
          <div className="flex items-start justify-between gap-3"><div><strong>{row.invoiceNo ?? <span className="text-muted">{t('invoices.draft')}</span>}</strong><div className="mt-1 text-xs text-muted">{row.clientName} · {row.site.name}</div></div><div className="flex items-center gap-1"><StatusBadge kind="invoice" status={row.status} />{rowMenu(row)}</div></div>
          <DateText value={row.invoiceDate} />
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div><span className="block text-muted">{t('invoices.total')}</span><Money paise={row.totalPaise} /></div>
            <div><span className="block text-muted">{t('invoices.paid')}</span><Money paise={row.paidPaise} /></div>
            <div><span className="block text-muted">{t('invoices.outstanding')}</span><Money paise={row.outstandingPaise} /></div>
          </div>
        </div>}
      />
      <Pagination page={Number(params.page)} pageSize={PAGE_SIZE} total={meta?.total ?? 0} onChange={(page) => setParams({ page: String(page) })} />

      {selectMode && (
        <BulkActionBar
          count={selection.count}
          onClear={selection.clear}
          onSelectAll={pageIds.length > 0 ? () => selection.selectAll(pageIds) : undefined}
          allSelected={selection.headerState(pageIds) === 'all'}
        >
          {actions.cancel && (
            <Button variant="danger" disabled={bulkMutation.isPending} onClick={() => setDialog('cancel')}>
              {t('invoices.bulkCancel')}
            </Button>
          )}
          {actions.issue && (
            <Button disabled={bulkMutation.isPending} onClick={() => setDialog('issue')}>
              {t('invoices.bulkIssue')}
            </Button>
          )}
        </BulkActionBar>
      )}

      <ConfirmDialog
        open={dialog === 'issue'}
        title={t('invoices.issueTitle')}
        message={[
          t('invoices.issueConfirm', { n: issuePlan.send.length }),
          issuePlan.skipped.length > 0 ? t('invoices.bulkSkipped', { n: issuePlan.skipped.length }) : '',
          progress,
        ].filter(Boolean).join('\n\n')}
        confirmLabel={t('invoices.bulkIssue')}
        loading={bulkMutation.isPending}
        onConfirm={() => {
          if (issuePlan.send.length > 0) send('issue');
        }}
        onClose={closeDialog}
      />

      <ReasonDialog
        open={dialog === 'cancel'}
        title={t('invoices.cancelTitle')}
        message={[
          t('invoices.cancelDescription', { n: cancelPlan.send.length }),
          cancelPlan.skipped.length > 0 ? t('invoices.bulkSkipped', { n: cancelPlan.skipped.length }) : '',
          progress,
        ].filter(Boolean).join(' ')}
        label={t('invoices.cancelReason')}
        minLength={5}
        maxLength={300}
        confirmLabel={t('invoices.bulkCancel')}
        danger
        loading={bulkMutation.isPending}
        onSubmit={(reason) => {
          if (cancelPlan.send.length > 0) send('cancel', reason);
        }}
        onClose={closeDialog}
      />

      <BulkResultDialog
        failures={failures}
        title={failureTitle}
        getLabel={(id) => sentNames.get(id) ?? id}
        onClose={() => setFailures([])}
      />
    </div>
  );
}