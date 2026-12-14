import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import { api } from '../../../api/client';
import type { EmployeeDto, ListMeta, Role, EmployeeStatus } from '../../../api/types';
import { useAuth } from '../../../api/session';
import { DateText } from '../../../components/data/DateText';
import { FilterBar } from '../../../components/data/FilterBar';
import { PageHeader } from '../../../components/data/PageHeader';
import { useBulkStatus } from '../../../components/data/useBulkStatus';
import { Pagination } from '../../../components/data/Pagination';
import { ResponsiveList, type ResponsiveColumn } from '../../../components/data/ResponsiveList';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { Button } from '../../../components/ui/Button';
import { Select } from '../../../components/ui/fields/Select';
import { useT } from '../../../i18n';
import { BULK_HEAVY_BATCH_SIZE } from '../../../lib/bulk';
import { useDebounced } from '../../../lib/useDebounced';
import { useQueryParams } from '../../../lib/useQueryParams';
import { formatEmployeeCode } from '../../../lib/employeeCode';
import {
  designationLabel,
  showsDesignation,
} from '../../../lib/employeeDesignation';

const DEFAULT_PARAMS = {
  q: '',
  status: 'all',
  role: 'all',
  sort: 'default',
  page: '1',
};

const PAGE_SIZE = 25;

const STATUS_VALUES: EmployeeStatus[] = [
  'ACTIVE',
  'INACTIVE',
  'REVOKED',
];

const ROLE_VALUES: Role[] = [
  'WORKER',
  'SUB_ADMIN',
  'MAIN_ADMIN',
];

const SORT_VALUES = [
  'default',
  'srNo:asc',
  'name:asc',
  'dateOfJoining:desc',
] as const;

function validPage(value: string): number {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

function isStatus(value: string): value is EmployeeStatus {
  return STATUS_VALUES.some((status) => status === value);
}

function isRole(value: string): value is Role {
  return ROLE_VALUES.some((role) => role === value);
}

function isSort(value: string): value is (typeof SORT_VALUES)[number] {
  return SORT_VALUES.some((sort) => sort === value);
}

export function EmployeesPage() {
  const { t } = useT();
  const { can, user, isMainAdmin } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useQueryParams(DEFAULT_PARAMS);
  const debouncedSearch = useDebounced(params.q.trim(), 350);

  const status = isStatus(params.status) ? params.status : 'all';
  const role = isRole(params.role) ? params.role : 'all';
  const sort = isSort(params.sort) ? params.sort : 'default';
  const page = validPage(params.page);

  const requestParams = useMemo(() => ({
    ...(debouncedSearch ? { q: debouncedSearch } : {}),
    ...(status !== 'all' ? { status } : {}),
    ...(role !== 'all' ? { role } : {}),
    sort,
    page,
    pageSize: PAGE_SIZE,
  }), [debouncedSearch, status, role, sort, page]);

  const employeesQuery = useQuery({
    queryKey: ['employees', 'list', requestParams],
    queryFn: () => api.getList<EmployeeDto>('/employees', requestParams),
    placeholderData: (previousData) => previousData,
  });

  const rows = employeesQuery.data?.data ?? [];
  const meta: ListMeta | undefined = employeesQuery.data?.meta;

  // Activate or deactivate many employees. Not yourself, not the main admin,
  // not a revoked account; a sub admin can only change workers.
  const bulk = useBulkStatus<EmployeeDto>({
    prefix: 'employees',
    allowed: can('employee_management'),
    resetKey: JSON.stringify(requestParams),
    path: '/employees/bulk-status',
    body: ({ ids, action, reason }) => ({
      ids,
      action: action === 'ACTIVATE' ? 'REACTIVATE' : 'DEACTIVATE',
      ...(reason ? { reason } : {}),
    }),
    // Each row does a lot of work on the server, so fewer go in one request.
    size: BULK_HEAVY_BATCH_SIZE,
    invalidateRoots: ['employees', 'salary', 'dashboard'],
    isSelectable: (row) =>
      !employeesQuery.isPlaceholderData &&
      row.role !== 'MAIN_ADMIN' &&
      row.status !== 'REVOKED' &&
      row.id !== user?.employeeId &&
      (isMainAdmin || row.role === 'WORKER'),
    eligible: (action, row) =>
      row.status === (action === 'ACTIVATE' ? 'INACTIVE' : 'ACTIVE'),
    getName: (row) => `${row.name} · ${formatEmployeeCode(row.employeeCode)}`,
  });

  const hasActiveFilters = Boolean(
    params.q.trim() || status !== 'all' || role !== 'all' || sort !== 'default',
  );

  const statusOptions = [
    { value: 'all', label: t('common.all') },
    { value: 'ACTIVE', label: t('status.ACTIVE') },
    { value: 'INACTIVE', label: t('status.INACTIVE') },
    { value: 'REVOKED', label: t('status.REVOKED') },
  ];

  const roleOptions = [
    { value: 'all', label: t('common.all') },
    { value: 'WORKER', label: t('role.WORKER') },
    { value: 'SUB_ADMIN', label: t('role.SUB_ADMIN') },
    { value: 'MAIN_ADMIN', label: t('role.MAIN_ADMIN') },
  ];

  const sortOptions = [
    { value: 'default', label: t('employees.sortDefault') },
    { value: 'srNo:asc', label: t('employees.sortSerial') },
    { value: 'name:asc', label: t('employees.sortName') },
    { value: 'dateOfJoining:desc', label: t('employees.sortNewest') },
  ];

  const columns: ResponsiveColumn<EmployeeDto>[] = [
    {
      key: 'employeeCode',
      header: t('employees.id'),
      render: (employee) => (
        <span className="font-medium tabular text-ink">
          {formatEmployeeCode(employee.employeeCode)}
        </span>
      ),
    },
    {
      key: 'name',
      header: t('common.name'),
      render: (employee) => (
        <div className="min-w-0">
          <p className="font-medium text-ink">{employee.name}</p>
          {!showsDesignation(employee.role) && (
            <p className="mt-0.5 text-xs text-muted">
              {designationLabel(employee.designation)}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'email',
      header: t('common.email'),
      render: (employee) => (
        <span className="break-all">{employee.email}</span>
      ),
    },
    {
      key: 'joined',
      header: t('employees.joined'),
      render: (employee) => <DateText value={employee.dateOfJoining} />,
    },
    {
      key: 'designation',
      header: t('employees.designation'),
      render: (employee) =>
        showsDesignation(employee.role) ? (
          <span className="text-ink">
            {designationLabel(employee.designation)}
          </span>
        ) : (
          <StatusBadge kind="role" status={employee.role} />
        ),
    },
    {
      key: 'status',
      header: t('common.status'),
      render: (employee) => (
        <StatusBadge kind="employee" status={employee.status} />
      ),
    },
  ];

  const clearFilters = () => {
    setParams({ ...DEFAULT_PARAMS });
  };

  const clearSearchAndFilters = () => {
    clearFilters();
  };

  return (
    <div className={bulk.selecting ? 'space-y-4 pb-24' : 'space-y-4'}>
      <PageHeader fab
        title={t('employees.title')}
        actions={can('employee_management') && !bulk.selecting ? (
          <Button
            type="button"
            onClick={() => navigate('/admin/employees/new')}
          >
            {t('employees.add')}
          </Button>
        ) : undefined}
      />

      <FilterBar
        search={{
          value: params.q,
          onChange: (value) => setParams({ q: value }),
          placeholder: t('employees.searchPlaceholder'),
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

        <div className="w-full sm:w-40">
          <Select
            aria-label={t('common.role')}
            value={role}
            onChange={(value) => setParams({ role: value })}
            options={roleOptions}
          />
        </div>

        <div className="w-full sm:w-48">
          <Select
            aria-label={t('employees.sortLabel')}
            value={sort}
            onChange={(value) => setParams({ sort: value })}
            options={sortOptions}
          />
        </div>
      </FilterBar>

      {bulk.allowed && <div className="flex justify-end">{bulk.selectButton}</div>}

      <ResponsiveList<EmployeeDto>
        {...bulk.listProps(rows)}
        rows={rows}
        getKey={(employee) => employee.id}
        columns={columns}
        onRowClick={(employee) =>
          navigate(`/admin/employees/${employee.id}`)
        }
        loading={employeesQuery.isPending}
        error={employeesQuery.error}
        onRetry={() => void employeesQuery.refetch()}
        empty={{
          title: hasActiveFilters
            ? t('employees.emptyFiltered')
            : t('employees.empty'),
          action: hasActiveFilters ? (
            <Button type="button" variant="secondary" onClick={clearSearchAndFilters}>
              {t('common.clear')}
            </Button>
          ) : can('employee_management') ? (
            <Button type="button" onClick={() => navigate('/admin/employees/new')}>
              {t('employees.add')}
            </Button>
          ) : undefined,
        }}
        renderCard={(employee) => (
          <div className="min-w-0 space-y-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">
                {employee.name}
              </p>
              <p className="mt-1 text-xs text-muted">
                {showsDesignation(employee.role)
                  ? formatEmployeeCode(employee.employeeCode)
                  : `${formatEmployeeCode(employee.employeeCode)} · ${designationLabel(employee.designation)}`}
              </p>
              <p className="mt-1 break-all text-xs text-muted">
                {employee.email}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {showsDesignation(employee.role) ? (
                  <span className="inline-flex max-w-full items-center rounded-full bg-neutral-soft px-2.5 py-1 text-xs font-medium leading-4 text-muted">
                    <span className="truncate">
                      {designationLabel(employee.designation)}
                    </span>
                  </span>
                ) : (
                  <StatusBadge kind="role" status={employee.role} />
                )}
                <StatusBadge kind="employee" status={employee.status} />
              </div>
              <span className="text-xs text-muted">
                {t('employees.joined')}: <DateText value={employee.dateOfJoining} />
              </span>
            </div>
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