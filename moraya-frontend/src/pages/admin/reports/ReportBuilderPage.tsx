import { useMemo, useState, type FormEvent } from 'react';
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

import { api } from '../../../api/client';
import type { SiteDto } from '../../../api/types';
import { useT } from '../../../i18n';

import { PageHeader } from '../../../components/data/PageHeader';
import { Section } from '../../../components/data/Section';
import {
  EmptyState,
  ErrorState,
  SkeletonBlock,
} from '../../../components/data/States';

import { Button } from '../../../components/ui/Button';
import { Select } from '../../../components/ui/fields/Select';
import { SiteClientSelect } from '../../../components/ui/fields/SiteClientSelect';
import { SearchSelect } from '../../../components/ui/fields/SearchSelect';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { formatEmployeeCode } from '../../../lib/employeeCode';

interface ReportCatalogItem {
  key: string;
  title: string;
  group: 'WORK' | 'EXPENSE' | 'INCOME' | 'SALARY' | 'FINANCIAL';
  requiredFilters: string[];
}

interface EmployeeLookupItem {
  id: string;
  employeeCode: string;
  name: string;
  designation: string;
}

type FilterName =
  | 'site'
  | 'client'
  | 'employee'
  | 'designation'
  | 'status';

interface FilterRule {
  name: FilterName;
  required?: boolean;
}

const OVERALL_WORK_SITE_FILTERS: FilterRule[] = [
  { name: 'site' },
  { name: 'client' },
  { name: 'employee' },
  { name: 'designation' },
  { name: 'status' },
];

const FILTERS: Record<string, FilterRule[]> = {
  // Two Overall Work by Site reports: same filters on both.
  'overall-work-site': OVERALL_WORK_SITE_FILTERS,
  'overall-work-site-no-expense': OVERALL_WORK_SITE_FILTERS,
  'personal-employee-work': [
    { name: 'employee', required: true },
    { name: 'status' },
  ],
  'overall-employee-work': [
    { name: 'employee' },
    { name: 'site' },
    { name: 'client' },
    { name: 'designation' },
    { name: 'status' },
  ],
  'site-invoice': [
    { name: 'site', required: true },
    { name: 'status' },
  ],
  'overall-site-expense': [
    { name: 'site' },
    { name: 'client' },
    { name: 'employee' },
    { name: 'status' },
  ],
  'individual-site-expense': [
    { name: 'site', required: true },
    { name: 'status' },
  ],
  'employee-expense': [
    { name: 'employee', required: true },
    { name: 'status' },
  ],
  'overall-site-income': [
    { name: 'site' },
    { name: 'client' },
    { name: 'status' },
  ],
  'individual-site-income': [
    { name: 'site', required: true },
    { name: 'status' },
  ],
  'individual-employee-salary': [
    { name: 'employee', required: true },
  ],
  'overall-salary': [
    { name: 'employee' },
    { name: 'designation' },
    { name: 'status' },
  ],
  'employee-salary-expense-summary': [
    { name: 'employee', required: true },
  ],
  'site-net-balance': [
    { name: 'site' },
    { name: 'client' },
  ],
  'overall-financial-summary': [
    { name: 'site' },
    { name: 'client' },
  ],
};

const PERIODS = [
  'today',
  'this-week',
  'this-month',
  'previous-month',
  'this-fy',
  'all',
  'custom',
];

const VERIFICATION_STATUSES = [
  'PENDING_VERIFICATION',
  'VERIFIED',
  'CHANGES_REQUESTED',
  'REJECTED',
  'CANCELLED',
];

const INCOME_STATUSES = [
  'PENDING',
  'RECEIVED',
  'PARTIALLY_RECEIVED',
  'CANCELLED',
];

const SALARY_STATUSES = [
  'PENDING',
  'PAID',
  'PARTIALLY_PAID',
  'CANCELLED',
];

export function ReportBuilderPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const { key = '' } = useParams<{ key: string }>();
  const [searchParams] = useSearchParams();

  const [period, setPeriod] = useState(
    searchParams.get('period') ?? 'this-month',
  );
  const [from, setFrom] = useState(searchParams.get('from') ?? '');
  const [to, setTo] = useState(searchParams.get('to') ?? '');
  const [siteId, setSiteId] = useState(
    searchParams.get('siteId') ?? '',
  );
  const [employeeId, setEmployeeId] = useState(
    searchParams.get('employeeId') ?? '',
  );
  const [client, setClient] = useState(
    searchParams.get('client') ?? '',
  );
  const [designation, setDesignation] = useState(
    searchParams.get('designation') ?? '',
  );
  const [status, setStatus] = useState(
    searchParams.get('status') ?? '',
  );

  const catalogQuery = useQuery({
    queryKey: ['reports', 'catalog'],
    queryFn: () => api.get<ReportCatalogItem[]>('/reports'),
    staleTime: 5 * 60 * 1000,
  });

  const lookupQuery = useQuery({
    queryKey: ['lookup', 'employees'],
    queryFn: () => api.get<EmployeeLookupItem[]>('/employees/lookup'),
    staleTime: 5 * 60 * 1000,
  });

  const [siteSearch, setSiteSearch] = useState('');

  const sitesQuery = useQuery({
    queryKey: ['reports', 'sites', siteSearch],
    queryFn: () =>
      api.getList<SiteDto>('/sites', {
        q: siteSearch,
        pageSize: 20,
      }),
    enabled: true,
  });

  const selectedSiteQuery = useQuery({
    queryKey: ['reports', 'site', siteId],
    queryFn: () => api.get<SiteDto>(`/sites/${siteId}`),
    enabled: Boolean(siteId),
  });

  const report = catalogQuery.data?.find(
    (item) => item.key === key,
  );

  const rules = FILTERS[key] ?? [];
  const employees = lookupQuery.data ?? [];

  const designations = useMemo(
    () =>
      [
        ...new Set(
          employees
            .map((item) => item.designation)
            .filter(Boolean),
        ),
      ].sort((a, b) => a.localeCompare(b)),
    [employees],
  );

  const sites = useMemo(() => {
    const items = sitesQuery.data?.data ?? [];
    const selected = selectedSiteQuery.data;

    return selected && !items.some((item) => item.id === selected.id)
      ? [selected, ...items]
      : items;
  }, [selectedSiteQuery.data, sitesQuery.data]);

  const requiredMissing = rules.some(
    (rule) =>
      rule.required &&
      !(
        rule.name === 'site'
          ? siteId
          : rule.name === 'employee'
            ? employeeId
            : rule.name === 'client'
              ? client
              : rule.name === 'designation'
                ? designation
                : status
      ),
  );

  const customInvalid =
    period === 'custom' &&
    (!from || !to || from > to);

  const titleKey = `doc.report.${key}`;

  const title =
    t(titleKey) === titleKey
      ? report?.title ?? key
      : t(titleKey);

  const statusValues =
    report?.group === 'INCOME'
      ? INCOME_STATUSES
      : report?.group === 'SALARY'
        ? SALARY_STATUSES
        : VERIFICATION_STATUSES;

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!report || requiredMissing || customInvalid) return;

    const params = new URLSearchParams();

    params.set('period', period);

    if (period === 'custom') {
      params.set('from', from);
      params.set('to', to);
    }

    if (employeeId) params.set('employeeId', employeeId);
    if (siteId) params.set('siteId', siteId);
    if (client) params.set('client', client);
    if (designation) params.set('designation', designation);
    if (status) params.set('status', status);

    navigate(
      `/admin/reports/${key}/preview?${params.toString()}`,
    );
  }

  if (catalogQuery.isLoading) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <SkeletonBlock h="h-8" w="w-2/3" />
        <SkeletonBlock h="h-64" />
      </div>
    );
  }

  if (catalogQuery.error) {
    return (
      <ErrorState
        error={catalogQuery.error}
        onRetry={() => void catalogQuery.refetch()}
      />
    );
  }

  if (!report) {
    return (
      <EmptyState
        title={t('reportBuilder.notFound')}
        action={
          <Link
            className="text-sm font-medium text-primary underline"
            to="/admin/reports"
          >
            {t('reportBuilder.backToReports')}
          </Link>
        }
      />
    );
  }

  const has = (name: FilterName) =>
    rules.some((rule) => rule.name === name);

  const required = (name: FilterName) =>
    rules.some(
      (rule) => rule.name === name && rule.required,
    );

  const label = (name: FilterName) => (
    <span>
      {t(`reportBuilder.filters.${name}`)}
      {required(name) && (
        <span
          className="ml-1 text-bad"
          aria-label={t('reportBuilder.required')}
        >
          *
        </span>
      )}
    </span>
  );

  return (
    <div className="mx-auto max-w-[560px] space-y-5">
      <PageHeader
        title={title}
        backTo="/admin/reports"
        subtitle={t('reportBuilder.subtitle')}
      />

      <form onSubmit={generate} className="space-y-4">
        <Section title={t('reportBuilder.period')}>
          <div className="space-y-3">
            <Select
              id="report-period"
              value={period}
              onChange={setPeriod}
              options={PERIODS.map((value) => ({
                value,
                label: t(`period.${value}`),
              }))}
            />

            {period === 'custom' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-sm font-medium">
                  {t('reportBuilder.from')}
                  <DateInput
                    hint={t('picker.fromDate')}
                    max={to || undefined}
                    value={from}
                    onChange={setFrom}
                    invalid={!from || Boolean(to && from > to)}
                  />
                </label>

                <label className="block space-y-1 text-sm font-medium">
                  {t('reportBuilder.to')}
                  <DateInput
                    hint={t('picker.toDate')}
                    value={to}
                    onChange={setTo}
                    min={from || undefined}
                    invalid={!to || Boolean(from && from > to)}
                  />
                </label>
              </div>
            )}

            {customInvalid && (
              <p className="text-xs text-bad">
                {t('reportBuilder.customRange')}
              </p>
            )}
          </div>
        </Section>

        {rules.length > 0 && (
          <Section title={t('reportBuilder.filtersTitle')}>
            <div className="space-y-4">
              {has('employee') && (
                <label className="block space-y-1 text-sm font-medium">
                  {label('employee')}
                  <SearchSelect<EmployeeLookupItem>
                    value={employeeId || null}
                    onChange={(id) => setEmployeeId(id ?? '')}
                    items={employees}
                    getId={(item) => item.id}
                    getLabel={(item) => item.name}
                    getSublabel={(item) =>
                      `${formatEmployeeCode(item.employeeCode)} · ${item.designation}`
                    }
                    placeholder={t('reportBuilder.selectEmployee')}
                    emptyText={t('reportBuilder.noEmployees')}
                    loading={lookupQuery.isLoading}
                    clearable
                  />
                </label>
              )}

              {has('site') && (
                <label className="block space-y-1 text-sm font-medium">
                  {label('site')}
                  <SearchSelect<SiteDto>
                    value={siteId || null}
                    onChange={(id) => {
                      setSiteId(id ?? '');
                      setClient('');
                    }}
                    items={sites}
                    getId={(item) => item.id}
                    getLabel={(item) => item.name}
                    getSublabel={(item) =>
                      `${item.clientName} · ${item.location}`
                    }
                    placeholder={t('reportBuilder.selectSite')}
                    emptyText={t('reportBuilder.noSites')}
                    loading={
                      sitesQuery.isLoading ||
                      selectedSiteQuery.isLoading
                    }
                    onSearch={setSiteSearch}
                    clearable
                  />
                </label>
              )}

              {has('client') && (
                <label className="block space-y-1 text-sm font-medium">
                  {label('client')}
                  <SiteClientSelect
                    siteId={siteId}
                    value={client}
                    onChange={setClient}
                    placeholder={t('reportBuilder.allClients')}
                  />
                </label>
              )}

              {has('designation') && (
                <label className="block space-y-1 text-sm font-medium">
                  {label('designation')}
                  <Select
                    value={designation}
                    onChange={setDesignation}
                    placeholder={t('reportBuilder.allDesignations')}
                    options={designations.map((name) => ({
                      value: name,
                      label: name,
                    }))}
                  />
                </label>
              )}

              {has('status') && (
                <label className="block space-y-1 text-sm font-medium">
                  {label('status')}
                  <Select
                    value={status}
                    onChange={setStatus}
                    placeholder={t('reportBuilder.officialDefault')}
                    options={statusValues.map((value) => ({
                      value,
                      label: t(`status.${value}`),
                    }))}
                  />
                </label>
              )}
            </div>
          </Section>
        )}

        <p className="text-xs text-muted">
          {t('reportBuilder.note')}
        </p>

        {requiredMissing && (
          <p className="text-sm text-bad">
            {t('reportBuilder.requiredMessage')}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Link
            to="/admin/reports"
            className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {t('reportBuilder.backToReports')}
          </Link>

          <Button
            type="submit"
            disabled={requiredMissing || customInvalid}
          >
            {t('reportBuilder.generate')}
          </Button>
        </div>
      </form>
    </div>
  );
}