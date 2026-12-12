import { categoryText } from '../../../lib/categories';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import { api } from '../../../api/client';
import type {
  ExpenseCategory,
  ExpenseListItem,
  ListMeta,
  SiteDto,
  VerificationStatus,
} from '../../../api/types';
import { DateText } from '../../../components/data/DateText';
import { FilterBar } from '../../../components/data/FilterBar';
import { Money } from '../../../components/data/Money';
import { PageHeader } from '../../../components/data/PageHeader';
import { Pagination } from '../../../components/data/Pagination';
import {
  ResponsiveList,
  type ResponsiveColumn,
} from '../../../components/data/ResponsiveList';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { SummaryStrip } from '../../../components/data/SummaryStrip';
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
  category: 'all',
  from: '',
  to: '',
  sort: 'expenseDate:desc',
  page: '1',
};

const STATUSES: VerificationStatus[] = [
  'PENDING_VERIFICATION',
  'VERIFIED',
  'CHANGES_REQUESTED',
  'REJECTED',
  'CANCELLED',
];

const CATEGORIES: ExpenseCategory[] = [
  'TRAVEL',
  'FOOD',
  'TRANSPORT',
  'OTHER',
];

const SORTS = [
  'expenseDate:desc',
  'amountPaise:desc',
  'expenseDate:asc',
] as const;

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

export function ExpensesPage() {
  const { t } = useT();
  const navigate = useNavigate();

  const [params, setParams] = useQueryParams(DEFAULT_PARAMS);
  const [siteSearch, setSiteSearch] = useState('');

  const debouncedQ = useDebounced(params.q.trim(), 350);
  const debouncedSiteSearch = useDebounced(siteSearch.trim(), 300);

  const page = safePage(params.page);

  const status = STATUSES.includes(
    params.status as VerificationStatus,
  )
    ? params.status
    : 'all';

  const category = CATEGORIES.includes(
    params.category as ExpenseCategory,
  )
    ? params.category
    : 'all';

  const sort = SORTS.includes(
    params.sort as (typeof SORTS)[number],
  )
    ? params.sort
    : 'expenseDate:desc';

  const employeesQuery = useQuery({
    queryKey: ['employees', 'lookup'],
    queryFn: () => api.get<EmployeeLookup[]>('/employees/lookup'),
    staleTime: 5 * 60 * 1000,
  });

  const sitesQuery = useQuery({
    queryKey: ['sites', 'search', debouncedSiteSearch],
    queryFn: () =>
      api.getList<SiteDto>('/sites', {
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

  const siteItems = useMemo(() => {
    const rows = sitesQuery.data?.data ?? [];

    return selectedSiteQuery.data &&
      !rows.some((site) => site.id === selectedSiteQuery.data?.id)
      ? [selectedSiteQuery.data, ...rows]
      : rows;
  }, [sitesQuery.data, selectedSiteQuery.data]);

  const requestParams = useMemo(
    () => ({
      ...(debouncedQ ? { q: debouncedQ } : {}),
      ...(status !== 'all' ? { status } : {}),
      ...(params.siteId ? { siteId: params.siteId } : {}),
      ...(params.employeeId ? { employeeId: params.employeeId } : {}),
      ...(category !== 'all' ? { category } : {}),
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
      category,
      params.from,
      params.to,
      sort,
      page,
    ],
  );

  const expensesQuery = useQuery({
    queryKey: ['expenses', 'list', requestParams],
    queryFn: () =>
      api.getList<ExpenseListItem>('/expenses', requestParams),
    placeholderData: (previous) => previous,
  });

  const totals = expensesQuery.data?.meta.totals ?? {};

  const activeFilters = Boolean(
    params.q.trim() ||
      status !== 'all' ||
      params.siteId ||
      params.employeeId ||
      category !== 'all' ||
      params.from ||
      params.to ||
      sort !== 'expenseDate:desc',
  );

  const statusOptions = [
    { value: 'all', label: t('common.all') },
    ...STATUSES.map((value) => ({
      value,
      label: t(`status.${value}`),
    })),
  ];

  const categoryOptions = [
    { value: 'all', label: t('common.all') },
    ...CATEGORIES.map((value) => ({
      value,
      label: t(`category.${value}`),
    })),
  ];

  const sortOptions = [
    {
      value: 'expenseDate:desc',
      label: t('expenses.sortNewest'),
    },
    {
      value: 'amountPaise:desc',
      label: t('expenses.sortHighest'),
    },
    {
      value: 'expenseDate:asc',
      label: t('expenses.sortOldest'),
    },
  ];

  const columns: ResponsiveColumn<ExpenseListItem>[] = [
    {
      key: 'expense',
      header: t('expenses.expenseNo'),
      render: (row) => (
        <span className="font-medium">{row.expenseNo}</span>
      ),
    },
    {
      key: 'date',
      header: t('common.date'),
      render: (row) => <DateText value={row.expenseDate} />,
    },
    {
      key: 'employee',
      header: t('common.employee'),
      render: (row) => (
        <div>
          <p>{row.employee.name}</p>
          <p className="text-xs text-muted">
            {formatEmployeeCode(row.employee.employeeCode)}
          </p>
        </div>
      ),
    },
    {
      key: 'site',
      header: t('common.site'),
      render: (row) => row.site.name,
    },
    {
      key: 'category',
      header: t('expenses.category'),
      render: (row) => categoryText(row, t),
    },
    {
      key: 'amount',
      header: t('common.amount'),
      align: 'right',
      render: (row) => (
        <span
          className={
            row.status === 'CANCELLED'
              ? 'text-muted line-through'
              : ''
          }
        >
          <Money paise={row.amountPaise} />
        </span>
      ),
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
    <div className="space-y-4">
      <PageHeader title={t('expenses.title')} />

      <SummaryStrip
        items={[
          {
            label: t('expenses.verified'),
            value: <Money paise={totals.verifiedPaise ?? 0} />,
            tone: 'ok',
          },
          {
            label: t('expenses.pending'),
            value: <Money paise={totals.pendingPaise ?? 0} />,
            tone: 'warn',
          },
          {
            label: t('expenses.cancelledRejected'),
            value: <Money paise={totals.cancelledPaise ?? 0} />,
            tone: 'muted',
          },
        ]}
      />

      {expensesQuery.data?.meta.totalsApproximate && (
        <p className="text-xs text-muted">
          {t('expenses.approximate')}
        </p>
      )}

      <FilterBar
        search={{
          value: params.q,
          onChange: (value) => setParams({ q: value }),
          placeholder: t('expenses.searchPlaceholder'),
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

        <div className="w-full sm:w-44">
          <Select
            aria-label={t('expenses.category')}
            value={category}
            onChange={(value) => setParams({ category: value })}
            options={categoryOptions}
          />
        </div>

        <div className="w-full sm:w-64">
          <SearchSelect<SiteDto>
            value={params.siteId || null}
            onChange={(value) =>
              setParams({ siteId: value ?? '' })
            }
            items={siteItems}
            getId={(site) => site.id}
            getLabel={(site) => site.name}
            getSublabel={(site) =>
              `${site.location} · ${site.clientName}`
            }
            onSearch={setSiteSearch}
            loading={
              sitesQuery.isFetching ||
              selectedSiteQuery.isFetching
            }
            placeholder={t('expenses.sitePlaceholder')}
            emptyText={t('expenses.noSites')}
            clearable
          />
        </div>

        <div className="w-full sm:w-64">
          <SearchSelect<EmployeeLookup>
            value={params.employeeId || null}
            onChange={(value) =>
              setParams({ employeeId: value ?? '' })
            }
            items={employeesQuery.data ?? []}
            getId={(employee) => employee.id}
            getLabel={(employee) => employee.name}
            getSublabel={(employee) =>
              `${formatEmployeeCode(employee.employeeCode)} · ${employee.designation}`
            }
            loading={employeesQuery.isPending}
            placeholder={t('expenses.employeePlaceholder')}
            emptyText={t('expenses.noEmployees')}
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
            aria-label={t('expenses.sortLabel')}
            value={sort}
            onChange={(value) => setParams({ sort: value })}
            options={sortOptions}
          />
        </div>
      </FilterBar>

      <ResponsiveList
        rows={expensesQuery.data?.data ?? []}
        getKey={(row) => row.id}
        columns={columns}
        onRowClick={(row) =>
          navigate(`/admin/expenses/${row.id}`)
        }
        loading={expensesQuery.isPending}
        error={expensesQuery.error}
        onRetry={() => void expensesQuery.refetch()}
        empty={{ title: t('expenses.empty') }}
        renderCard={(row) => (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{row.expenseNo}</strong>
              <StatusBadge
                kind="verification"
                status={row.status}
              />
            </div>

            <p className="text-xs text-muted">
              <DateText value={row.expenseDate} />
            </p>

            <div>
              <p className="font-medium">{row.employee.name}</p>
              <p className="text-xs text-muted">
                {formatEmployeeCode(row.employee.employeeCode)}
              </p>
            </div>

            <p className="text-sm">
              {row.site.name} · {categoryText(row, t)}
            </p>

            <div className="flex justify-between border-t border-line pt-2 text-sm">
              <span className="text-muted">
                {t('common.amount')}
              </span>
              <span
                className={
                  row.status === 'CANCELLED'
                    ? 'line-through text-muted'
                    : ''
                }
              >
                <Money paise={row.amountPaise} />
              </span>
            </div>
          </div>
        )}
      />

      {expensesQuery.data && (
        <Pagination
          page={(expensesQuery.data.meta as ListMeta).page}
          pageSize={PAGE_SIZE}
          total={expensesQuery.data.meta.total}
          onChange={(nextPage) =>
            setParams({ page: String(nextPage) })
          }
        />
      )}
    </div>
  );
}