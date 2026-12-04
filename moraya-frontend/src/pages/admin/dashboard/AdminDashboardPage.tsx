import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';

import { api } from '../../../api/client';
import type {
  AdminDashboard,
  ExpenseListItem,
  IncomeListItem,
  WorkEntryListItem,
} from '../../../api/types';
import { useAuth } from '../../../api/session';
import { DateText } from '../../../components/data/DateText';
import { Money } from '../../../components/data/Money';
import { PageHeader } from '../../../components/data/PageHeader';
import { Section } from '../../../components/data/Section';
import {
  EmptyState,
  ErrorState,
  SkeletonBlock,
} from '../../../components/data/States';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { SegmentedControl } from '../../../components/ui/fields/SegmentedControl';
import { useT } from '../../../i18n';
import { formatMonth } from '../../../lib/format';

const PERIODS = [
  'today',
  'this-week',
  'this-month',
  'previous-month',
  'this-fy',
  'all',
] as const;

type DashboardPeriod = (typeof PERIODS)[number];

function isDashboardPeriod(
  value: string | null,
): value is DashboardPeriod {
  return PERIODS.some((period) => period === value);
}

function StatTile({
  label,
  value,
  href,
  warning = false,
  className = '',
}: {
  label: string;
  value: ReactNode;
  href?: string;
  warning?: boolean;
  className?: string;
}) {
  const content = (
    <div
      className={`h-full min-w-0 rounded-lg border border-line bg-surface p-3 sm:p-4 ${
        href ? 'transition-colors hover:bg-neutral-soft' : ''
      }`}
    >
      <p className="text-xs font-medium text-muted">{label}</p>

      <div
        className={`mt-2 text-2xl font-semibold leading-8 tabular ${
          warning ? 'text-warn' : 'text-ink'
        }`}
      >
        {value}
      </div>
    </div>
  );

  return href ? (
    <Link
      to={href}
      className={`block min-w-0 rounded-lg ${className} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
    >
      {content}
    </Link>
  ) : (
    <div className={`min-w-0 ${className}`}>{content}</div>
  );
}

function MobileBalanceCard({
  label,
  balance,
  items,
}: {
  label: string;
  balance: number | null;
  items: { label: string; paise: number | null }[];
}) {
  return (
    <div className="app-hero rounded-xl p-5 text-white lg:hidden">
      <p className="text-sm text-white/80">{label}</p>
      <p className="mt-1 break-words text-[32px] font-bold leading-10 tabular">
        <Money paise={balance} className="!text-white" />
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2">
        {items.map((item) => (
          <div key={item.label} className="min-w-0 rounded-lg bg-white/15 px-3 py-2.5">
            <p className="truncate text-xs text-white/80">{item.label}</p>
            <p className="mt-0.5 break-words text-base font-semibold tabular">
              <Money paise={item.paise} className="!text-white" />
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-label="Loading dashboard">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="rounded-lg border border-line bg-surface p-4"
          >
            <SkeletonBlock h="h-3" w="w-2/3" />
            <SkeletonBlock
              h="h-7"
              w="w-1/2"
              className="mt-3"
            />
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="rounded-lg border border-line bg-surface p-4"
          >
            <SkeletonBlock
              h="h-5"
              w="w-1/3"
              className="mb-5"
            />

            {Array.from({ length: 3 }, (_, row) => (
              <SkeletonBlock
                key={row}
                h="h-4"
                w="w-full"
                className="mb-4"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function WorkRows({
  rows,
}: {
  rows: WorkEntryListItem[];
}) {
  return (
    <div className="divide-y divide-line">
      {rows.map((item) => (
        <Link
          key={item.id}
          to={`/admin/work/${item.id}`}
          className="flex min-w-0 items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink">
              {item.entryNo} · {item.surveyor.name}
            </p>

            <p className="mt-1 truncate text-xs text-muted">
              {item.site.name} ·{' '}
              <DateText value={item.workDate} />
            </p>
          </div>

          <StatusBadge
            kind="verification"
            status={item.status}
          />
        </Link>
      ))}
    </div>
  );
}

function ExpenseRows({
  rows,
}: {
  rows: ExpenseListItem[];
}) {
  return (
    <div className="divide-y divide-line">
      {rows.map((item) => (
        <Link
          key={item.id}
          to={`/admin/expenses/${item.id}`}
          className="flex min-w-0 items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink">
              {item.expenseNo} · {item.employee.name}
            </p>

            <p className="mt-1 truncate text-xs text-muted">
              {item.site.name} ·{' '}
              <DateText value={item.expenseDate} />
            </p>
          </div>

          <div className="shrink-0 text-right">
            <Money
              paise={item.amountPaise}
              className="text-sm font-medium"
            />

            <div className="mt-1">
              <StatusBadge
                kind="verification"
                status={item.status}
              />
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}

function IncomeRows({
  rows,
}: {
  rows: IncomeListItem[];
}) {
  return (
    <div className="divide-y divide-line">
      {rows.map((item) => (
        <Link
          key={item.id}
          to={`/admin/income/${item.id}`}
          className="flex min-w-0 items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink">
              {item.incomeNo} · {item.siteName}
            </p>

            <p className="mt-1 truncate text-xs text-muted">
              {item.clientName} ·{' '}
              <DateText value={item.incomeDate} />
            </p>
          </div>

          <div className="shrink-0 text-right">
            <Money
              paise={item.receivedPaise}
              className="text-sm font-medium"
            />

            <div className="mt-1">
              <StatusBadge
                kind="income"
                status={item.status}
              />
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}

export function AdminDashboardPage() {
  const { t } = useT();
  const { can } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawPeriod = searchParams.get('period');

  const period: DashboardPeriod = isDashboardPeriod(rawPeriod)
    ? rawPeriod
    : 'this-month';

  const query = useQuery({
    queryKey: ['dashboard', 'admin', period],
    queryFn: () =>
      api.get<AdminDashboard>(
        '/admin/dashboard',
        { period },
      ),
    refetchOnWindowFocus: true,
  });

  const periodOptions = PERIODS.map((value) => ({
    value,
    label: t(`period.${value}`),
  }));

  const changePeriod = (value: string) => {
    if (!isDashboardPeriod(value)) return;

    const next = new URLSearchParams(searchParams);
    next.set('period', value);

    setSearchParams(next, { replace: true });
  };

  const data = query.data;

  const canViewWork = can(
    'work_expense_view',
    'verification',
  );

  const canViewIncome = can('income_management');
  const canViewExpenses = canViewWork;
  const canViewSalary = can('salary_management');
  const canViewEmployees = can('employee_management');

  const pendingApprovals =
    data?.recent.pendingVerification ?? [];

  const work = canViewWork
    ? data?.recent.work ?? []
    : [];

  const expenses = canViewExpenses
    ? data?.recent.expenses ?? []
    : [];

  const income = canViewIncome
    ? data?.recent.income ?? []
    : [];

  const salaries = canViewSalary
    ? data?.pendingSalaries ?? []
    : [];

  const employeeActivity =
    data?.employeeActivity ?? [];

  const activeSites = data?.activeSites ?? [];

  const hasFinancialOverview =
    data?.money.siteIncomePaise !== null &&
    data?.money.siteIncomePaise !== undefined &&
    data.money.siteExpensePaise !== null &&
    data.money.siteExpensePaise !== undefined;

  const hasAnyContent = Boolean(
    data &&
      (
        data.counts.activeEmployees > 0 ||
        data.counts.activeSites > 0 ||
        data.counts.pendingVerification > 0 ||
        data.money.siteIncomePaise !== null ||
        data.money.siteExpensePaise !== null ||
        data.money.salaryPendingPaise !== null ||
        pendingApprovals.length ||
        work.length ||
        expenses.length ||
        income.length ||
        salaries.length ||
        employeeActivity.length ||
        activeSites.length
      ),
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('dashboard.title')}
        subtitle={data?.period.label}
        actions={
          <>
            <div className="hidden w-full lg:block">
              <SegmentedControl
                value={period}
                onChange={changePeriod}
                options={periodOptions}
                ariaLabel={t('common.period')}
              />
            </div>

            <div className="w-full lg:hidden">
              <SegmentedControl
                value={period}
                onChange={changePeriod}
                options={periodOptions}
                ariaLabel={t('common.period')}
                className="app-chips"
              />
            </div>
          </>
        }
      />

      {query.isPending && <DashboardSkeleton />}

      {query.isError && (
        <ErrorState
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      )}

      {data && (
        <>
          {hasFinancialOverview && (
            <MobileBalanceCard
              label={t('dashboard.netBalance')}
              balance={data.money.netBalancePaise}
              items={[
                { label: t('dashboard.income'), paise: data.money.siteIncomePaise },
                { label: t('dashboard.expenses'), paise: data.money.siteExpensePaise },
              ]}
            />
          )}

          <div className="grid grid-cols-3 gap-2 lg:gap-3 xl:grid-cols-6">
            <StatTile
              label={t('dashboard.activeEmployees')}
              value={data.counts.activeEmployees}
              href={
                canViewEmployees
                  ? '/admin/employees'
                  : undefined
              }
            />

            <StatTile
              label={t('dashboard.activeSites')}
              value={data.counts.activeSites}
              href="/admin/sites"
            />

            {can('verification') && (
              <StatTile
                label={t('dashboard.pendingApprovals')}
                value={data.counts.pendingVerification}
                href="/admin/approvals"
                warning={
                  data.counts.pendingVerification > 0
                }
              />
            )}

            {canViewIncome &&
              data.money.siteIncomePaise !== null && (
                <StatTile
                  label={t('dashboard.siteIncome')}
                  className={hasFinancialOverview ? 'max-lg:hidden' : 'max-lg:col-span-3'}
                  value={
                    <Money
                      paise={data.money.siteIncomePaise}
                      strong
                    />
                  }
                />
              )}

            {canViewExpenses &&
              data.money.siteExpensePaise !== null && (
                <StatTile
                  label={t('dashboard.siteExpenses')}
                  className={hasFinancialOverview ? 'max-lg:hidden' : 'max-lg:col-span-3'}
                  value={
                    <Money
                      paise={data.money.siteExpensePaise}
                      strong
                    />
                  }
                />
              )}

            {canViewSalary &&
              data.money.salaryPendingPaise !== null && (
                <StatTile
                  label={t('dashboard.salaryPending')}
                  className="max-lg:col-span-3"
                  value={
                    <Money
                      paise={data.money.salaryPendingPaise}
                      strong
                    />
                  }
                />
              )}
          </div>

          {hasFinancialOverview && (
            <Section title={t('dashboard.overview')} className="max-lg:hidden">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-muted">
                    {t('dashboard.income')}
                  </span>

                  <Money
                    paise={data.money.siteIncomePaise}
                    strong
                  />
                </div>

                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-muted">
                    {t('dashboard.expenses')}
                  </span>

                  <Money
                    paise={data.money.siteExpensePaise}
                    strong
                  />
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-line pt-3 text-sm">
                  <span className="font-medium text-ink">
                    {t('dashboard.netBalance')}
                  </span>

                  <Money
                    paise={data.money.netBalancePaise}
                    strong
                    tone={
                      (data.money.netBalancePaise ?? 0) < 0
                        ? 'bad'
                        : 'default'
                    }
                  />
                </div>

                <p className="text-xs text-muted">
                  {t('dashboard.formula')}
                </p>
              </div>
            </Section>
          )}

          <div className="grid gap-4 xl:grid-cols-2">
            {can('verification') &&
              pendingApprovals.length > 0 && (
                <Section
                  title={t('dashboard.needsApproval')}
                  actions={
                    <Link
                      className="text-sm font-medium text-primary hover:underline"
                      to="/admin/approvals"
                    >
                      {t('dashboard.openApprovals')}
                    </Link>
                  }
                >
                  <div className="divide-y divide-line">
                    {pendingApprovals
                      .slice(0, 5)
                      .map((item) => (
                        <Link
                          key={item.id}
                          to={`/admin/work/${item.id}`}
                          className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">
                              {item.surveyor.name} ·{' '}
                              {item.site.name}
                            </p>

                            <p className="mt-1 text-xs text-muted">
                              <DateText value={item.workDate} /> ·{' '}
                              {item.entryNo}
                            </p>
                          </div>

                          <Money
                            paise={
                              item.expense?.amountPaise ?? null
                            }
                            className="shrink-0 text-sm"
                          />
                        </Link>
                      ))}
                  </div>
                </Section>
              )}

            {canViewWork && work.length > 0 && (
              <Section
                title={t('dashboard.recentWork')}
                actions={
                  <Link
                    className="text-sm font-medium text-primary hover:underline"
                    to="/admin/work"
                  >
                    {t('dashboard.viewAll')}
                  </Link>
                }
              >
                <WorkRows rows={work.slice(0, 5)} />
              </Section>
            )}

            {canViewExpenses && expenses.length > 0 && (
              <Section
                title={t('dashboard.recentExpenses')}
                actions={
                  <Link
                    className="text-sm font-medium text-primary hover:underline"
                    to="/admin/expenses"
                  >
                    {t('dashboard.viewAll')}
                  </Link>
                }
              >
                <ExpenseRows rows={expenses.slice(0, 5)} />
              </Section>
            )}

            {canViewIncome && income.length > 0 && (
              <Section
                title={t('dashboard.recentIncome')}
                actions={
                  <Link
                    className="text-sm font-medium text-primary hover:underline"
                    to="/admin/income"
                  >
                    {t('dashboard.viewAll')}
                  </Link>
                }
              >
                <IncomeRows rows={income.slice(0, 5)} />
              </Section>
            )}

            {canViewSalary && salaries.length > 0 && (
              <Section
                title={t('dashboard.pendingSalaries')}
              >
                <div className="divide-y divide-line">
                  {salaries.slice(0, 5).map((item) => (
                    <Link
                      key={item.id}
                      to="/admin/salary"
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">
                          {item.employeeName}
                        </p>

                        <p className="mt-1 text-xs text-muted">
                          {formatMonth(item.periodMonth)}
                        </p>
                      </div>

                      <Money
                        paise={item.pendingPaise}
                        className="shrink-0 text-sm font-medium"
                      />
                    </Link>
                  ))}
                </div>
              </Section>
            )}

            {employeeActivity.length > 0 && (
              <Section
                title={t('dashboard.employeeActivity')}
              >
                <div className="divide-y divide-line">
                  {employeeActivity
                    .slice(0, 5)
                    .map((item) => (
                      <div
                        key={item.employeeId}
                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <p className="min-w-0 truncate text-sm font-medium text-ink">
                          {item.name}
                        </p>

                        <div className="flex shrink-0 gap-3 text-xs tabular">
                          <span className="text-ok">
                            {t('dashboard.verifiedCount')}:{' '}
                            {item.verifiedWorkEntries}
                          </span>

                          <span className="text-muted">
                            {t('dashboard.pendingCount')}:{' '}
                            {item.pendingWorkEntries}
                          </span>
                        </div>
                      </div>
                    ))}
                </div>
              </Section>
            )}

            {activeSites.length > 0 && (
              <Section title={t('dashboard.busySites')}>
                <div className="divide-y divide-line">
                  {activeSites
                    .slice(0, 5)
                    .map((item) => (
                      <Link
                        key={item.id}
                        to={`/admin/sites/${item.id}`}
                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink">
                            {item.name}
                          </p>

                          <p className="mt-1 truncate text-xs text-muted">
                            {item.clientName}
                          </p>
                        </div>

                        <span className="shrink-0 text-sm font-medium tabular text-ink">
                          {item.verifiedWorkEntries}
                        </span>
                      </Link>
                    ))}
                </div>
              </Section>
            )}
          </div>

          {!hasAnyContent && (
            <EmptyState title={t('dashboard.nothing')} />
          )}
        </>
      )}
    </div>
  );
}