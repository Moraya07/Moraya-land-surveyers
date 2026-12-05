import { MobileFilters } from '../../../components/data/MobileFilters';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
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
import { SearchSelect } from '../../../components/ui/fields/SearchSelect';
import { Select } from '../../../components/ui/fields/Select';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { TextInput } from '../../../components/ui/fields/TextInput';
import { Button } from '../../../components/ui/Button';
import { useDebounced } from '../../../lib/useDebounced';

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

  const clients = useQuery({
    queryKey: ['sites', 'clients'],
    queryFn: () => api.get<string[]>('/sites/clients'),
    staleTime: 300000,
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
    <div className="space-y-5">
      <PageHeader fab
        title={t('income.title')}
        actions={
          <Button onClick={() => navigate('/admin/income/new')}>
            {t('income.add')}
          </Button>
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
            setParams({ siteId: siteId ?? '' })
          }
          items={siteItems}
          getId={(site) => site.id}
          getLabel={(site) => site.name}
          getSublabel={(site) => site.clientName}
          placeholder={t('income.allSites')}
          emptyText={t('income.noResults')}
          onSearch={setSiteSearch}
        />

        <Select
          value={params.clientName}
          onChange={(clientName) =>
            setParams({ clientName })
          }
          placeholder={t('income.allClients')}
          options={(clients.data ?? []).map((client) => ({
            value: client,
            label: client,
          }))}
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

      <ResponsiveList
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
    </div>
  );
}