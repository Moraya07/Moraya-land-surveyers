import { useMemo } from 'react';
import {
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

import { api } from '../../../api/client';
import type { AuditItem } from '../../../api/types';
import { useT } from '../../../i18n';

import { useDebounced } from '../../../lib/useDebounced';
import { formatDateTime } from '../../../lib/format';

import { PageHeader } from '../../../components/data/PageHeader';
import { FilterBar } from '../../../components/data/FilterBar';
import { ResponsiveList } from '../../../components/data/ResponsiveList';
import { Pagination } from '../../../components/data/Pagination';

import { Select } from '../../../components/ui/fields/Select';
import { SearchSelect } from '../../../components/ui/fields/SearchSelect';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { formatEmployeeCode } from '../../../lib/employeeCode';

interface AuditCatalog {
  entityTypes: string[];
  actions: string[];
}

interface EmployeeLookupItem {
  id: string;
  employeeCode: string;
  name: string;
  designation: string;
}

const PAGE_SIZE = 25;

function humanise(value: string): string {
  return value
    .toLowerCase()
    .split('_')
    .map(
      (part) =>
        part.charAt(0).toUpperCase() + part.slice(1),
    )
    .join(' ');
}

export function AuditLogsPage() {
  const { t } = useT();
  const navigate = useNavigate();

  const [searchParams, setSearchParams] =
    useSearchParams();

  const q = searchParams.get('q') ?? '';
  const debouncedQ = useDebounced(q, 300);

  const entityType =
    searchParams.get('entityType') ?? '';

  const action = searchParams.get('action') ?? '';
  const actorId = searchParams.get('actorId') ?? '';
  const from = searchParams.get('from') ?? '';
  const to = searchParams.get('to') ?? '';

  const page = Math.max(
    1,
    Number(searchParams.get('page') ?? '1') || 1,
  );

  const catalogQuery = useQuery({
    queryKey: ['audit', 'actions'],
    queryFn: () => api.get<AuditCatalog>('/audit-logs/actions'),
    staleTime: 5 * 60 * 1000,
  });

  const lookupQuery = useQuery({
    queryKey: ['lookup', 'employees'],
    queryFn: () =>
      api.get<EmployeeLookupItem[]>('/employees/lookup'),
    staleTime: 5 * 60 * 1000,
  });

  const listParams = useMemo(
    () => ({
      entityType,
      action,
      actorId,
      from,
      to,
      q: debouncedQ,
      page,
      pageSize: PAGE_SIZE,
    }),
    [
      entityType,
      action,
      actorId,
      from,
      to,
      debouncedQ,
      page,
    ],
  );

  const auditQuery = useQuery({
    queryKey: ['audit', 'list', listParams],
    queryFn: () =>
      api.getList<AuditItem>('/audit-logs', listParams),
  });

  const employees = lookupQuery.data ?? [];

  const hasActive = Boolean(
    q || entityType || action || actorId || from || to,
  );

  const setFilter = (values: Record<string, string>) => {
    const next = new URLSearchParams(searchParams);

    for (const [key, value] of Object.entries(values)) {
      if (value) {
        next.set(key, value);
      } else {
        next.delete(key);
      }
    }

    next.delete('page');
    setSearchParams(next);
  };

  const clear = () => setSearchParams({});

  const entityLabel = (value: string) => {
    const key = `audit.entity.${value}`;

    return t(key) === key ? value : t(key);
  };

  const actionLabel = (value: string) => {
    const key = `audit.action.${value}`;

    return t(key) === key ? humanise(value) : t(key);
  };

  const rows = auditQuery.data?.data ?? [];
  const meta = auditQuery.data?.meta;

  const columns = [
    {
      key: 'summary',
      header: t('audit.summary'),
      render: (item: AuditItem) => (
        <span className="font-semibold text-ink">
          {item.summary}
        </span>
      ),
    },
    {
      key: 'actor',
      header: t('audit.who'),
      render: (item: AuditItem) => (
        <span>
          {item.actor?.name ?? t('audit.system')}
        </span>
      ),
    },
    {
      key: 'time',
      header: t('audit.when'),
      render: (item: AuditItem) => (
        <span className="whitespace-nowrap text-muted">
          {formatDateTime(item.createdAt)}
        </span>
      ),
    },
    {
      key: 'entity',
      header: t('audit.type'),
      render: (item: AuditItem) => (
        <span className="inline-flex rounded border border-line bg-neutral-soft px-2 py-1 text-xs text-muted">
          {entityLabel(item.entityType)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title={t('audit.title')} />

      <FilterBar
        search={{
          value: q,
          onChange: (value) => setFilter({ q: value }),
          placeholder: t('audit.searchPlaceholder'),
        }}
        hasActive={hasActive}
        onClear={clear}
      >
        <div className="w-full sm:w-44">
          <Select
            value={entityType}
            onChange={(value) => setFilter({ entityType: value })}
            placeholder={t('audit.allTypes')}
            options={(catalogQuery.data?.entityTypes ?? []).map(
              (value) => ({
                value,
                label: entityLabel(value),
              }),
            )}
          />
        </div>

        <div className="w-full sm:w-52">
          <Select
            value={action}
            onChange={(value) => setFilter({ action: value })}
            placeholder={t('audit.allActions')}
            options={(catalogQuery.data?.actions ?? []).map(
              (value) => ({
                value,
                label: actionLabel(value),
              }),
            )}
          />
        </div>

        <div className="w-full sm:w-56">
          <SearchSelect<EmployeeLookupItem>
            value={actorId || null}
            onChange={(value) =>
              setFilter({ actorId: value ?? '' })
            }
            items={employees}
            getId={(item) => item.id}
            getLabel={(item) => item.name}
            getSublabel={(item) =>
              `${formatEmployeeCode(item.employeeCode)} · ${item.designation}`
            }
            placeholder={t('audit.selectWho')}
            emptyText={t('audit.noPeople')}
            loading={lookupQuery.isLoading}
            clearable
          />
        </div>

        <label className="block w-full space-y-1 text-xs font-medium text-muted sm:w-40">
          {t('audit.from')}
          <DateInput
            hint={t('picker.fromDate')}
            value={from}
            onChange={(value) => setFilter({ from: value })}
            max={to || undefined}
          />
        </label>

        <label className="block w-full space-y-1 text-xs font-medium text-muted sm:w-40">
          {t('audit.to')}
          <DateInput
            hint={t('picker.toDate')}
            value={to}
            onChange={(value) => setFilter({ to: value })}
            min={from || undefined}
          />
        </label>
      </FilterBar>

      <ResponsiveList
        rows={rows}
        getKey={(item) => item.id}
        columns={columns}
        onRowClick={(item) =>
          navigate(`/admin/audit/${item.id}`)
        }
        renderCard={(item) => (
          <div className="space-y-2">
            <div className="text-sm font-semibold text-ink">
              {item.summary}
            </div>

            <div className="flex flex-wrap items-center gap-1 text-xs text-muted">
              <span>
                {t('audit.by')}{' '}
                {item.actor?.name ?? t('audit.system')}
              </span>

              <span aria-hidden="true">·</span>

              <span>{formatDateTime(item.createdAt)}</span>
            </div>

            <span className="inline-flex rounded border border-line bg-neutral-soft px-2 py-1 text-xs text-muted">
              {entityLabel(item.entityType)}
            </span>
          </div>
        )}
        loading={
          auditQuery.isLoading || catalogQuery.isLoading
        }
        error={auditQuery.error || catalogQuery.error}
        onRetry={() => {
          void auditQuery.refetch();
          void catalogQuery.refetch();
        }}
        empty={{ title: t('audit.empty') }}
      />

      {meta && (
        <Pagination
          page={meta.page}
          pageSize={meta.pageSize}
          total={meta.total}
          onChange={(nextPage) => {
            const next = new URLSearchParams(searchParams);
            next.set('page', String(nextPage));
            setSearchParams(next);
          }}
        />
      )}
    </div>
  );
}