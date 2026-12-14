
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import { api } from '../../../api/client';
import type { ListMeta, SiteDto, SiteStatus } from '../../../api/types';
import { useAuth } from '../../../api/session';
import { DateText } from '../../../components/data/DateText';
import { FilterBar } from '../../../components/data/FilterBar';
import { PageHeader } from '../../../components/data/PageHeader';
import { useBulkStatus } from '../../../components/data/useBulkStatus';
import { Pagination } from '../../../components/data/Pagination';
import {
  ResponsiveList,
  type ResponsiveColumn,
} from '../../../components/data/ResponsiveList';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { Button } from '../../../components/ui/Button';
import { Select } from '../../../components/ui/fields/Select';
import { useT } from '../../../i18n';
import { formatMoney } from '../../../lib/format';
import { useDebounced } from '../../../lib/useDebounced';
import { useQueryParams } from '../../../lib/useQueryParams';

const DEFAULT_PARAMS = {
  q: '',
  status: 'all',
  client: 'all',
  sort: 'srNo:desc',
  page: '1',
};

const PAGE_SIZE = 25;

const STATUS_VALUES: SiteStatus[] = [
  'ACTIVE',
  'COMPLETED',
  'INACTIVE',
];

const SORT_VALUES = [
  'srNo:desc',
  'name:asc',
  'clientName:asc',
  'siteDate:desc',
] as const;

function validPage(value: string): number {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

function isStatus(value: string): value is SiteStatus {
  return STATUS_VALUES.some((status) => status === value);
}

function isSort(value: string): value is (typeof SORT_VALUES)[number] {
  return SORT_VALUES.some((sort) => sort === value);
}

export function SitesPage() {
  const { t } = useT();
  const { can } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useQueryParams(DEFAULT_PARAMS);
  const debouncedSearch = useDebounced(params.q.trim(), 350);

  const status = isStatus(params.status) ? params.status : 'all';
  const client = params.client || 'all';
  const sort = isSort(params.sort) ? params.sort : 'srNo:desc';
  const page = validPage(params.page);
  const canManageSites = can('site_management');
  const canViewRates = can('billing_management');

  const clientsQuery = useQuery({
    queryKey: ['sites', 'clients'],
    queryFn: () => api.get<string[]>('/sites/clients'),
    staleTime: 5 * 60 * 1000,
  });

  const requestParams = useMemo(() => ({
    ...(debouncedSearch ? { q: debouncedSearch } : {}),
    ...(status !== 'all' ? { status } : {}),
    ...(client !== 'all' ? { client } : {}),
    sort,
    page,
    pageSize: PAGE_SIZE,
  }), [client, debouncedSearch, page, sort, status]);

  const sitesQuery = useQuery({
    queryKey: ['sites', 'list', requestParams],
    queryFn: () => api.getList<SiteDto>('/sites', requestParams),
    placeholderData: (previousData) => previousData,
  });

  const rows = sitesQuery.data?.data ?? [];

  // Activate or deactivate many sites. Deactivating needs one reason, saved
  // for every site. A completed site cannot be activated without a reason, so
  // it is reported as not done (activate it from its own page).
  const bulk = useBulkStatus<SiteDto>({
    prefix: 'sites',
    allowed: canManageSites,
    resetKey: JSON.stringify(requestParams),
    path: '/sites/bulk-status',
    body: ({ ids, action, reason }) => ({
      ids,
      status: action === 'ACTIVATE' ? 'ACTIVE' : 'INACTIVE',
      ...(reason ? { reason } : {}),
    }),
    invalidateRoots: ['sites', 'dashboard'],
    // While the old page is still on screen its rows must not be ticked.
    isSelectable: () => !sitesQuery.isPlaceholderData,
    eligible: (action, row) =>
      action === 'ACTIVATE' ? row.status !== 'ACTIVE' : row.status !== 'INACTIVE',
    getName: (row) => row.name,
  });
  const meta: ListMeta | undefined = sitesQuery.data?.meta;

  const hasActiveFilters = Boolean(
    params.q.trim() ||
    status !== 'all' ||
    client !== 'all' ||
    sort !== 'srNo:desc',
  );

  const statusOptions = [
    { value: 'all', label: t('common.all') },
    { value: 'ACTIVE', label: t('status.ACTIVE') },
    { value: 'COMPLETED', label: t('status.COMPLETED') },
    { value: 'INACTIVE', label: t('status.INACTIVE') },
  ];

  const clientOptions = [
    { value: 'all', label: t('sites.allClients') },
    ...(clientsQuery.data ?? []).map((name) => ({
      value: name,
      label: name,
    })),
  ];

  const sortOptions = [
    { value: 'srNo:desc', label: t('sites.sortNewest') },
    { value: 'name:asc', label: t('sites.sortName') },
    { value: 'clientName:asc', label: t('sites.sortClient') },
    { value: 'siteDate:desc', label: t('sites.sortDate') },
  ];

  const columns: ResponsiveColumn<SiteDto>[] = [
    {
      key: 'site',
      header: t('common.site'),
      render: (site) => (
        <div className="min-w-0">
          <p className="font-medium text-ink">{site.name}</p>
          <p className="mt-0.5 text-xs text-muted">{site.location}</p>
        </div>
      ),
    },
    {
      key: 'client',
      header: t('sites.client'),
      render: (site) => <span>{site.clientName}</span>,
    },
    {
      key: 'siteDate',
      header: t('sites.siteDate'),
      render: (site) => <DateText value={site.siteDate} />,
    },
    ...(canViewRates
      ? [{
          key: 'rate',
          header: t('sites.rate'),
          align: 'right' as const,
          render: (site: SiteDto) => (
            <span className="tabular">
              {site.defaultRatePaise === null
                ? '—'
                : formatMoney(site.defaultRatePaise)}
            </span>
          ),
        }]
      : []),
    {
      key: 'status',
      header: t('common.status'),
      render: (site) => <StatusBadge kind="site" status={site.status} />,
    },
  ];

  const clearFilters = () => {
    setParams({ ...DEFAULT_PARAMS });
  };

  return (
    <div className={bulk.selecting ? 'space-y-4 pb-24' : 'space-y-4'}>
      <PageHeader fab
        title={t('sites.title')}
        actions={canManageSites && !bulk.selecting ? (
          <Button
            type="button"
            onClick={() => navigate('/admin/sites/new')}
          >
            {t('sites.add')}
          </Button>
        ) : undefined}
      />

      <FilterBar
        search={{
          value: params.q,
          onChange: (value) => setParams({ q: value }),
          placeholder: t('sites.searchPlaceholder'),
        }}
        hasActive={hasActiveFilters}
        onClear={clearFilters}
      >
        <div className="w-full sm:w-40">
          <Select
            aria-label={t('common.status')}
            value={status}
            onChange={(value) => setParams({ status: value })}
            options={statusOptions}
          />
        </div>

        <div className="w-full sm:w-52">
          <Select
            aria-label={t('sites.client')}
            value={client}
            onChange={(value) => setParams({ client: value })}
            options={clientOptions}
            disabled={clientsQuery.isPending || clientsQuery.isError}
          />
        </div>

        <div className="w-full sm:w-48">
          <Select
            aria-label={t('sites.sortLabel')}
            value={sort}
            onChange={(value) => setParams({ sort: value })}
            options={sortOptions}
          />
        </div>
      </FilterBar>

      {clientsQuery.isError && (
        <p className="text-xs text-muted" role="status">
          {t('sites.clientsUnavailable')}
        </p>
      )}

      {bulk.allowed && <div className="flex justify-end">{bulk.selectButton}</div>}

      <ResponsiveList<SiteDto>
        {...bulk.listProps(rows)}
        rows={rows}
        getKey={(site) => site.id}
        columns={columns}
        onRowClick={(site) => navigate(`/admin/sites/${site.id}`)}
        loading={sitesQuery.isPending}
        error={sitesQuery.error}
        onRetry={() => void sitesQuery.refetch()}
        empty={{
          title: hasActiveFilters
            ? t('sites.emptyFiltered')
            : t('sites.empty'),
          action: hasActiveFilters ? (
            <Button
              type="button"
              variant="secondary"
              onClick={clearFilters}
            >
              {t('common.clear')}
            </Button>
          ) : canManageSites ? (
            <Button
              type="button"
              onClick={() => navigate('/admin/sites/new')}
            >
              {t('sites.add')}
            </Button>
          ) : undefined,
        }}
        renderCard={(site) => (
          <div className="min-w-0 space-y-3">
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold text-ink">
                {site.name}
              </p>
              <p className="mt-1 break-words text-xs text-muted">
                {site.location}
              </p>
              <p className="mt-1 break-words text-xs text-muted">
                {site.clientName}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge kind="site" status={site.status} />
              <span className="text-xs text-muted">
                {t('sites.siteDate')}: <DateText value={site.siteDate} />
              </span>
            </div>

            {canViewRates && (
              <div className="flex items-center justify-between border-t border-line pt-2 text-sm">
                <span className="text-muted">{t('sites.rate')}</span>
                <span className="font-medium tabular text-ink">
                  {site.defaultRatePaise === null
                    ? '—'
                    : formatMoney(site.defaultRatePaise)}
                </span>
              </div>
            )}
          </div>
        )}
      />

      {meta && (
        <Pagination
          page={meta.page}
          pageSize={meta.pageSize}
          total={meta.total}
          onChange={(nextPage) => setParams({ page: String(nextPage) })}
        />
      )}

      {bulk.panel(rows)}
    </div>
  );
}
