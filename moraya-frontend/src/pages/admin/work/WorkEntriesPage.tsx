import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import { api } from '../../../api/client';
import type { ListMeta, SiteDto, VerificationStatus, WorkEntryListItem } from '../../../api/types';
import { DateText } from '../../../components/data/DateText';
import { FilterBar } from '../../../components/data/FilterBar';
import { Money } from '../../../components/data/Money';
import { PageHeader } from '../../../components/data/PageHeader';
import { Pagination } from '../../../components/data/Pagination';
import { ResponsiveList, type ResponsiveColumn } from '../../../components/data/ResponsiveList';
import { useWorkBulkReview } from '../../../components/work/useWorkBulkReview';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { Button } from '../../../components/ui/Button';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { SearchSelect } from '../../../components/ui/fields/SearchSelect';
import { Select } from '../../../components/ui/fields/Select';
import { useT } from '../../../i18n';
import { useDebounced } from '../../../lib/useDebounced';
import { useQueryParams } from '../../../lib/useQueryParams';
import { formatEmployeeCode } from '../../../lib/employeeCode';

const PAGE_SIZE = 25;
const DEFAULT_PARAMS = {
  q: '',
  status: 'all',
  siteId: '',
  employeeId: '',
  from: '',
  to: '',
  sort: 'workDate:desc',
  page: '1',
};

const STATUSES: VerificationStatus[] = [
  'PENDING_VERIFICATION',
  'VERIFIED',
  'CHANGES_REQUESTED',
  'REJECTED',
  'CANCELLED',
];

const SORTS = ['workDate:desc', 'workDate:asc', 'entryNo:desc'] as const;

interface EmployeeLookup {
  id: string;
  name: string;
  employeeCode: string;
  designation: string;
}

function safePage(value: string): number {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

export function WorkEntriesPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const [params, setParams] = useQueryParams(DEFAULT_PARAMS);
  const [siteSearch, setSiteSearch] = useState('');

  const debouncedQ = useDebounced(params.q.trim(), 350);
  const debouncedSiteSearch = useDebounced(siteSearch.trim(), 300);
  const page = safePage(params.page);

  const status = STATUSES.includes(params.status as VerificationStatus)
    ? params.status
    : 'all';

  const sort = SORTS.includes(params.sort as (typeof SORTS)[number])
    ? params.sort
    : 'workDate:desc';

  const employeesQuery = useQuery({
    queryKey: ['employees', 'lookup'],
    queryFn: () => api.get<EmployeeLookup[]>('/employees/lookup'),
    staleTime: 5 * 60 * 1000,
  });

  const sitesQuery = useQuery({
    queryKey: ['sites', 'search', debouncedSiteSearch],
    queryFn: () => api.getList<SiteDto>('/sites', {
      q: debouncedSiteSearch || undefined,
      pageSize: 20,
      page: 1,
    }),
    staleTime: 30_000,
  });

  const selectedSiteQuery = useQuery({
    queryKey: ['sites', 'detail', params.siteId],
    queryFn: () => api.get<SiteDto>(`/sites/${params.siteId}`),
    enabled: Boolean(params.siteId),
    staleTime: 5 * 60 * 1000,
  });

  const requestParams = useMemo(
    () => ({
      ...(debouncedQ ? { q: debouncedQ } : {}),
      ...(status !== 'all' ? { status } : {}),
      ...(params.siteId ? { siteId: params.siteId } : {}),
      ...(params.employeeId ? { employeeId: params.employeeId } : {}),
      ...(params.from ? { from: params.from } : {}),
      ...(params.to ? { to: params.to } : {}),
      sort,
      page,
      pageSize: PAGE_SIZE,
    }),
    [
      debouncedQ,
      status,
      params.siteId,
      params.employeeId,
      params.from,
      params.to,
      sort,
      page,
    ],
  );

  const workQuery = useQuery({
    queryKey: ['work', 'list', requestParams],
    queryFn: () => api.getList<WorkEntryListItem>('/work-entries', requestParams),
    placeholderData: (previous) => previous,
  });

  // Approve, request changes or reject many pending entries. The selection is
  // cleared by itself when the page, a filter or the search changes.
  const review = useWorkBulkReview({ resetKey: JSON.stringify(requestParams) });
  const workRows = workQuery.data?.data ?? [];
  // While the old page is still on screen its rows must not be ticked.
  const reviewRows = workQuery.isPlaceholderData ? [] : workRows;

  const employees = employeesQuery.data ?? [];

  const siteItems = useMemo(() => {
    const results = sitesQuery.data?.data ?? [];
    const selected = selectedSiteQuery.data;

    return selected && !results.some((site) => site.id === selected.id)
      ? [selected, ...results]
      : results;
  }, [sitesQuery.data, selectedSiteQuery.data]);

  const activeFilters = Boolean(
    params.q.trim() ||
    status !== 'all' ||
    params.siteId ||
    params.employeeId ||
    params.from ||
    params.to ||
    sort !== 'workDate:desc',
  );

  const statusOptions = [
    { value: 'all', label: t('common.all') },
    ...STATUSES.map((value) => ({
      value,
      label: t(`status.${value}`),
    })),
  ];

  const sortOptions = [
    { value: 'workDate:desc', label: t('work.sortNewest') },
    { value: 'workDate:asc', label: t('work.sortOldest') },
    { value: 'entryNo:desc', label: t('work.sortEntry') },
  ];

  const columns: ResponsiveColumn<WorkEntryListItem>[] = [
    {
      key: 'entry',
      header: t('work.entry'),
      render: (row) => <span className="font-medium">{row.entryNo}</span>,
    },
    {
      key: 'date',
      header: t('work.dateTime'),
      render: (row) => (
        <span>
          <DateText value={row.workDate} /> {row.workTime}
        </span>
      ),
    },
    {
      key: 'site',
      header: t('common.site'),
      render: (row) => (
        <div>
          <p>{row.site.name}</p>
          <p className="text-xs text-muted">{row.site.clientName}</p>
        </div>
      ),
    },
    {
      key: 'surveyor',
      header: t('work.surveyor'),
      render: (row) => (
        <div>
          <p>{row.surveyor.name}</p>
          <p className="text-xs text-muted">{formatEmployeeCode(row.surveyor.employeeCode)}</p>
        </div>
      ),
    },
    {
      key: 'assistant',
      header: t('work.assistant'),
      render: (row) => row.assistant ? row.assistant.name : '—',
    },
    {
      key: 'expense',
      header: t('work.expense'),
      align: 'right',
      render: (row) => <Money paise={row.expense?.amountPaise} />,
    },
    {
      key: 'status',
      header: t('common.status'),
      render: (row) => (
        <StatusBadge kind="verification" status={row.status} />
      ),
    },
  ];

  function clearFilters() {
    setParams({ ...DEFAULT_PARAMS });
    setSiteSearch('');
  }

  return (
    <div className={review.selecting ? 'space-y-4 pb-24' : 'space-y-4'}>
      <PageHeader
        fab
        title={t('work.title')}
        actions={review.selecting ? undefined : (
          <Button type="button" onClick={() => navigate('/admin/work/new')}>
            {t('wAdd.title')}
          </Button>
        )}
      />

      <FilterBar
        search={{
          value: params.q,
          onChange: (value) => setParams({ q: value }),
          placeholder: t('work.searchPlaceholder'),
        }}
        hasActive={activeFilters}
        onClear={clearFilters}
      >
        <div className="w-full sm:w-44">
          <Select
            aria-label={t('common.status')}
            value={status}
            onChange={(value) => setParams({ status: value })}
            options={statusOptions}
          />
        </div>

        <div className="w-full sm:w-64">
          <SearchSelect<SiteDto>
            value={params.siteId || null}
            onChange={(value) => setParams({ siteId: value ?? '' })}
            items={siteItems}
            getId={(site) => site.id}
            getLabel={(site) => site.name}
            getSublabel={(site) => `${site.location} · ${site.clientName}`}
            onSearch={setSiteSearch}
            loading={sitesQuery.isFetching || selectedSiteQuery.isFetching}
            placeholder={t('work.sitePlaceholder')}
            emptyText={t('work.noSites')}
            clearable
          />
        </div>

        <div className="w-full sm:w-64">
          <SearchSelect<EmployeeLookup>
            value={params.employeeId || null}
            onChange={(value) => setParams({ employeeId: value ?? '' })}
            items={employees}
            getId={(employee) => employee.id}
            getLabel={(employee) => employee.name}
            getSublabel={(employee) =>
              `${formatEmployeeCode(employee.employeeCode)} · ${employee.designation}`
            }
            loading={employeesQuery.isPending}
            placeholder={t('work.employeePlaceholder')}
            emptyText={t('work.noEmployees')}
            clearable
          />
        </div>

        <div className="w-full sm:w-40">
          <DateInput
            hint={t('picker.fromDate')}
            max={params.to || undefined}
            value={params.from}
            onChange={(value) => setParams({ from: value })}
          />
        </div>

        <div className="w-full sm:w-40">
          <DateInput
            hint={t('picker.toDate')}
            min={params.from || undefined}
            value={params.to}
            onChange={(value) => setParams({ to: value })}
          />
        </div>

        <div className="w-full sm:w-48">
          <Select
            aria-label={t('work.sortLabel')}
            value={sort}
            onChange={(value) => setParams({ sort: value })}
            options={sortOptions}
          />
        </div>
      </FilterBar>

      {review.allowed && (
        <div className="flex justify-end">{review.selectButton}</div>
      )}

      <ResponsiveList
        {...review.listProps(reviewRows)}
        rows={workRows}
        getKey={(row) => row.id}
        columns={columns}
        onRowClick={(row) => navigate(`/admin/work/${row.id}`)}
        loading={workQuery.isPending}
        error={workQuery.error}
        onRetry={() => void workQuery.refetch()}
        empty={{ title: t('work.empty') }}
        renderCard={(row) => (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{row.entryNo}</strong>
              <StatusBadge kind="verification" status={row.status} />
            </div>
            <p className="text-xs text-muted">
              <DateText value={row.workDate} /> · {row.workTime}
            </p>
            <div>
              <p className="font-medium">{row.site.name}</p>
              <p className="text-xs text-muted">{row.site.clientName}</p>
            </div>
            <p className="text-sm">
              {t('work.surveyor')}: {row.surveyor.name}
            </p>
            <p className="text-sm">
              {t('work.assistant')}: {row.assistant?.name ?? '—'}
            </p>
            <div className="flex justify-between border-t border-line pt-2 text-sm">
              <span className="text-muted">{t('work.expense')}</span>
              <Money paise={row.expense?.amountPaise} />
            </div>
          </div>
        )}
      />

      {workQuery.data && (
        <Pagination
          page={(workQuery.data.meta as ListMeta).page}
          pageSize={PAGE_SIZE}
          total={workQuery.data.meta.total}
          onChange={(nextPage) => setParams({ page: String(nextPage) })}
        />
      )}

      {review.panel(reviewRows)}
    </div>
  );
}