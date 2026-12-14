import { MobileFilters } from '../../../components/data/MobileFilters';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../api/client';
import type { IncomeListItem, ListMeta, SiteDto } from '../../../api/types';
import { useQueryParams } from '../../../lib/useQueryParams';
import { useT } from '../../../i18n';
import { PageHeader } from '../../../components/data/PageHeader';
import { SummaryStrip } from '../../../components/data/SummaryStrip';
import { ResponsiveList } from '../../../components/data/ResponsiveList';
import { Pagination } from '../../../components/data/Pagination';
import { Money } from '../../../components/data/Money';
import { DateText } from '../../../components/data/DateText';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { SiteClientSelect } from '../../../components/ui/fields/SiteClientSelect';
import { SearchSelect } from '../../../components/ui/fields/SearchSelect';
import { Select } from '../../../components/ui/fields/Select';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { TextInput } from '../../../components/ui/fields/TextInput';
import { Button } from '../../../components/ui/Button';
import { useDebounced } from '../../../lib/useDebounced';
import { invalidate } from '../../../api/invalidate';
import { BulkActionBar } from '../../../components/data/BulkActionBar';
import { BulkResultDialog } from '../../../components/data/BulkResultDialog';
import { useToast } from '../../../components/ui/Toast';
import { runInChunks, type BulkResult } from '../../../lib/bulk';
import { useSelection } from '../../../lib/useSelection';
import {
  canReceive,
  collectReceivable,
  INCOME_FETCH_SIZE,
  totalToReceive,
} from '../../../lib/incomeBulk';
import { ReceiveIncomeDialog } from './ReceiveIncomeDialog';

const defaults = {
  q: '',
  siteId: '',
  status: '',
  clientName: '',
  from: '',
  to: '',
  sort: 'incomeDate:desc',
  page: '1',
};

const PAGE_SIZE = 25;

type IncomeMeta = Omit<ListMeta, 'totals'> & {
  totals?: {
    receivedPaise?: number;
    pendingPaise?: number;
  };
  totalsApproximate?: boolean;
};

export function IncomePage() {
  const { t } = useT();
  const navigate = useNavigate();

  const [params, setParams] = useQueryParams(defaults);
  const [siteSearch, setSiteSearch] = useState('');

  const query = useDebounced(params.q, 300);
  const debouncedSiteSearch = useDebounced(siteSearch, 300);

  const sites = useQuery({
    queryKey: ['income-sites', debouncedSiteSearch],
    queryFn: () =>
      api.getList<SiteDto>('/sites', {
        q: debouncedSiteSearch,
        page: 1,
        pageSize: 20,
      }),
  });

  const result = useQuery({
    queryKey: ['income', 'list', params, query],
    queryFn: () =>
      api.getList<IncomeListItem>('/income', {
        q: query,
        siteId: params.siteId,
        status: params.status,
        clientName: params.clientName,
        from: params.from,
        to: params.to,
        sort: params.sort,
        page: Number(params.page),
        pageSize: PAGE_SIZE,
      }),
  });

  const rows = result.data?.data ?? [];
  const meta = result.data?.meta as IncomeMeta | undefined;
  const siteItems = sites.data?.data ?? [];

  const toast = useToast();
  const queryClient = useQueryClient();
  const [selectMode, setSelectMode] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [processed, setProcessed] = useState(0);
  const [failures, setFailures] = useState<BulkResult['failed']>([]);
  // Names kept from the moment of sending: the list reloads afterwards.
  const [sentNames, setSentNames] = useState(new Map<string, string>());

  // Cleared by itself when the page, sort, a filter or the search changes.
  const selection = useSelection({
    resetKey: JSON.stringify([params, query]),
  });

  // Every record under these filters that can be received, all pages.
  const receivable = useQuery({
    queryKey: ['income', 'receivable', params.siteId, params.status, params.clientName, params.from, params.to, query],
    queryFn: () =>
      collectReceivable(params.status, (status, page) =>
        api.getList<IncomeListItem>('/income', {
          q: query,
          siteId: params.siteId,
          status,
          clientName: params.clientName,
          from: params.from,
          to: params.to,
          page,
          pageSize: INCOME_FETCH_SIZE,
        }),
      ),
    enabled: selectMode,
  });

  const matching = receivable.data ?? [];
  const pageIds = rows.filter(canReceive).map((row) => row.id);
  const known = new Map([...matching, ...rows].map((row) => [row.id, row]));
  const selectedRows = selection.selectedIds.flatMap((id) => {
    const row = known.get(id);
    return row && canReceive(row) ? [row] : [];
  });
  const allMatchingSelected = matching.every((row) => selection.isSelected(row.id));

  const receiveMutation = useMutation({
    mutationFn: (input: { ids: string[]; incomeDate: string; reason: string }) =>
      // Sent in chunks of the batch size, one after another.
      runInChunks(
        input.ids,
        (ids) =>
          api.post<BulkResult>('/income/bulk-receive', {
            ids,
            incomeDate: input.incomeDate,
            reason: input.reason,
          }),
        { onProgress: setProcessed },
      ),
    onSuccess: async (outcome) => {
      selection.clear();
      setSelectMode(false);
      setReceiveOpen(false);

      const counts = { done: outcome.done.length, failed: outcome.failed.length };

      if (counts.failed > 0) {
        toast.error(t('income.receiveResult', counts));
      } else {
        toast.success(t('income.receiveResult', counts));
      }

      setFailures(outcome.failed);

      await invalidate(queryClient, 'income', 'sites', 'dashboard', 'invoices');
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t('errors.generic'));
    },
  });

  const sending = useRef(false);
  sending.current = receiveMutation.isPending;
  const closeReceive = useCallback(() => {
    if (!sending.current) setReceiveOpen(false);
  }, []);

  const columns = useMemo(
    () => [
      {
        key: 'no',
        header: t('income.incomeNo'),
        render: (r: IncomeListItem) => (
          <span className="font-medium">{r.incomeNo}</span>
        ),
      },
      {
        key: 'date',
        header: t('common.date'),
        render: (r: IncomeListItem) => (
          <DateText value={r.incomeDate} />
        ),
      },
      {
        key: 'site',
        header: t('common.site'),
        render: (r: IncomeListItem) => (
          <div>
            {r.siteName}
            <div className="text-xs text-muted">{r.clientName}</div>
          </div>
        ),
      },
      {
        key: 'reference',
        header: t('income.reference'),
        render: (r: IncomeListItem) => r.reference || '—',
      },
      {
        key: 'invoice',
        header: t('income.invoice'),
        render: (r: IncomeListItem) =>
          r.invoiceId ? (
            <button
              className="text-primary underline"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/admin/invoices/${r.invoiceId}`);
              }}
            >
              {r.invoiceNo || t('income.invoice')}
            </button>
          ) : (
            '—'
          ),
      },
      {
        key: 'amount',
        header: t('common.amount'),
        align: 'right' as const,
        render: (r: IncomeListItem) => (
          <Money
            paise={r.amountPaise}
            className={
              r.status === 'CANCELLED'
                ? 'line-through text-muted'
                : ''
            }
          />
        ),
      },
      {
        key: 'received',
        header: t('income.received'),
        align: 'right' as const,
        render: (r: IncomeListItem) => (
          <Money paise={r.receivedPaise} />
        ),
      },
      {
        key: 'status',
        header: t('common.status'),
        render: (r: IncomeListItem) => (
          <StatusBadge kind="income" status={r.status} />
        ),
      },
    ],
    [t, navigate],
  );

  return (
    <div className={selectMode ? 'space-y-5 pb-32' : 'space-y-5'}>
      <PageHeader fab
        title={t('income.title')}
        actions={
          selectMode ? undefined : (
            <Button onClick={() => navigate('/admin/income/new')}>
              {t('income.add')}
            </Button>
          )
        }
      />

      <SummaryStrip
        items={[
          {
            label: t('income.received'),
            value: (
              <Money
                paise={meta?.totals?.receivedPaise ?? 0}
              />
            ),
            tone: 'ok',
          },
          {
            label: t('income.pending'),
            value: (
              <Money
                paise={meta?.totals?.pendingPaise ?? 0}
              />
            ),
            tone: 'warn',
          },
        ]}
      />

      {meta?.totalsApproximate && (
        <p className="text-xs text-muted">
          {t('income.totalsApproximate')}
        </p>
      )}

      <MobileFilters active={Boolean(params.q || params.status || params.siteId || params.clientName || params.from || params.to)}>
      <section className="grid grid-cols-1 gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-2 lg:grid-cols-3">
        <TextInput
          aria-label={t('common.search')}
          placeholder={t('common.search')}
          value={params.q}
          onChange={(e) => setParams({ q: e.target.value })}
        />

        <Select
          value={params.status}
          onChange={(status) => setParams({ status })}
          placeholder={t('income.allStatuses')}
          options={[
            'PENDING',
            'RECEIVED',
            'PARTIALLY_RECEIVED',
            'CANCELLED',
          ].map((value) => ({
            value,
            label: t(`status.${value}`),
          }))}
        />

        <SearchSelect<SiteDto>
          value={params.siteId || null}
          onChange={(siteId) =>
            setParams({ siteId: siteId ?? '', clientName: '' })
          }
          items={siteItems}
          getId={(site) => site.id}
          getLabel={(site) => site.name}
          getSublabel={(site) => site.clientName}
          placeholder={t('income.allSites')}
          emptyText={t('income.noResults')}
          onSearch={setSiteSearch}
        />

        <SiteClientSelect
          siteId={params.siteId}
          value={params.clientName}
          onChange={(clientName) => setParams({ clientName })}
          placeholder={t('income.allClients')}
        />

        <DateInput
          hint={t('picker.fromDate')}
          max={params.to || undefined}
          value={params.from}
          onChange={(from) => setParams({ from })}
          aria-label={t('common.from')}
        />

        <DateInput
          hint={t('picker.toDate')}
          min={params.from || undefined}
          value={params.to}
          onChange={(to) => setParams({ to })}
          aria-label={t('common.to')}
        />

        <Select
          value={params.sort}
          onChange={(sort) => setParams({ sort })}
          options={[
            {
              value: 'incomeDate:desc',
              label: t('income.sortNewest'),
            },
            {
              value: 'amountPaise:desc',
              label: t('income.sortHighest'),
            },
            {
              value: 'incomeDate:asc',
              label: t('income.sortOldest'),
            },
          ]}
        />
      </section>
      </MobileFilters>

      <div className="flex justify-end">
        <Button
          variant="secondary"
          onClick={() => {
            setSelectMode((value) => !value);
            selection.clear();
          }}
        >
          {selectMode ? t('common.cancel') : t('income.select')}
        </Button>
      </div>

      <ResponsiveList
        selectable={selectMode}
        selectedKeys={selection.selectedIds}
        onToggle={(id, checked) => selection.toggle(id, checked)}
        onToggleAll={(checked) => {
          if (checked) selection.selectAll(pageIds);
          else selection.clear();
        }}
        isSelectable={canReceive}
        rows={rows}
        getKey={(row) => row.id}
        columns={columns}
        onRowClick={(row) =>
          navigate(`/admin/income/${row.id}`)
        }
        loading={result.isLoading}
        error={result.error}
        onRetry={() => void result.refetch()}
        empty={{ title: t('income.empty') }}
        renderCard={(row) => (
          <div
            className={`space-y-2 ${
              row.status === 'CANCELLED' ? 'opacity-60' : ''
            }`}
          >
            <div className="flex justify-between gap-2">
              <strong>{row.incomeNo}</strong>
              <StatusBadge
                kind="income"
                status={row.status}
              />
            </div>

            <div className="text-sm text-muted">
              {row.siteName} · {row.clientName}
            </div>

            <DateText value={row.incomeDate} />

            <div className="flex justify-between">
              <Money
                paise={row.amountPaise}
                className={
                  row.status === 'CANCELLED'
                    ? 'line-through text-muted'
                    : ''
                }
              />
              <Money paise={row.receivedPaise} />
            </div>

            {row.invoiceId && (
              <button
                className="text-primary underline"
                onClick={() =>
                  navigate(`/admin/invoices/${row.invoiceId}`)
                }
              >
                {row.invoiceNo}
              </button>
            )}
          </div>
        )}
      />

      <Pagination
        page={Number(params.page)}
        pageSize={PAGE_SIZE}
        total={meta?.total ?? 0}
        onChange={(page) =>
          setParams({ page: String(page) })
        }
      />

      {selectMode && (
        <BulkActionBar
          count={selection.count}
          onClear={selection.clear}
          onSelectAll={
            pageIds.length > 0 ? () => selection.selectAll(pageIds) : undefined
          }
          allSelected={selection.headerState(pageIds) === 'all'}
        >
          {receivable.isError ? (
            <Button variant="ghost" onClick={() => void receivable.refetch()}>
              {t('income.matchingRetry')}
            </Button>
          ) : (
            (receivable.isPending || !allMatchingSelected) && (
              <Button
                variant="ghost"
                disabled={receivable.isPending}
                onClick={() => selection.selectAll(matching.map((row) => row.id))}
              >
                {receivable.isPending
                  ? t('income.matchingLoading')
                  : t('income.selectMatching', { n: matching.length })}
              </Button>
            )
          )}

          <Button
            disabled={selectedRows.length === 0 || receiveMutation.isPending}
            onClick={() => {
              setProcessed(0);
              setReceiveOpen(true);
            }}
          >
            {t('income.markReceived')}
          </Button>
        </BulkActionBar>
      )}

      <ReceiveIncomeDialog
        open={receiveOpen}
        count={selectedRows.length}
        amountPaise={totalToReceive(selectedRows)}
        loading={receiveMutation.isPending}
        processed={processed}
        onClose={closeReceive}
        onSubmit={(values) => {
          setSentNames(
            new Map(
              selectedRows.map((row) => [row.id, `${row.incomeNo} · ${row.siteName}`]),
            ),
          );
          receiveMutation.mutate({
            ids: selectedRows.map((row) => row.id),
            ...values,
          });
        }}
      />

      <BulkResultDialog
        failures={failures}
        title={t('income.receiveFailed')}
        getLabel={(id) => sentNames.get(id) ?? id}
        onClose={() => setFailures([])}
      />
    </div>
  );
}