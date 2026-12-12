import { Link, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import type { WorkerDashboard, WorkEntryListItem } from '../../api/types';
import { useT } from '../../i18n';
import { formatDate, formatMonth } from '../../lib/format';
import { PageHeader } from '../../components/data/PageHeader';
import { Section } from '../../components/data/Section';
import { StatusBadge } from '../../components/data/StatusBadge';
import { Money } from '../../components/data/Money';
import { EmptyState, ErrorState, SkeletonBlock, SkeletonCards } from '../../components/data/States';
import { Button } from '../../components/ui/Button';
import { formatEmployeeCode } from '../../lib/employeeCode';

function WorkCard({ item }: { item: WorkEntryListItem }) {
  return (
    <Link to={`/worker/work/${item.id}`} className="block rounded-lg border border-line bg-surface p-3 hover:bg-neutral-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-sm text-ink">{item.entryNo}</strong>
        <StatusBadge kind="verification" status={item.status} />
      </div>
      <p className="mt-2 text-sm text-ink">{item.site.name}</p>
      <p className="mt-1 text-xs text-muted">{formatDate(item.workDate)}</p>
    </Link>
  );
}

export function WorkerDashboardPage() {
  const { t } = useT();
  useEffect(() => {
    document.title = `${t('wDashboard.title')} | Moraya`;
  }, [t]);

  const navigate = useNavigate();
  const query = useQuery({
    queryKey: ['dashboard', 'worker'],
    queryFn: () => api.get<WorkerDashboard>('/worker/dashboard'),
  });

  const data = query.data;
  const firstName = data?.employee.name.trim().split(/\s+/)[0] ?? '';
  const counts = data?.counts;

  const countTiles = [
    { key: 'pending', label: t('wDashboard.pending'), value: counts?.pending ?? 0, href: '/worker/work?status=PENDING_VERIFICATION', tone: '' },
    { key: 'changes', label: t('wDashboard.changes'), value: counts?.changesRequested ?? 0, href: '/worker/changes', tone: (counts?.changesRequested ?? 0) > 0 ? 'border-warn bg-warn-soft' : '' },
    { key: 'verified', label: t('wDashboard.verified'), value: counts?.verified ?? 0, href: '/worker/work?status=VERIFIED', tone: '' },
    { key: 'rejected', label: t('wDashboard.rejected'), value: counts?.rejected ?? 0, href: '/worker/work?status=REJECTED', tone: '' },
  ];

  return (
    <div className="mx-auto max-w-3xl lg:max-w-4xl space-y-5">
      <PageHeader title={t('wDashboard.title')} />

      {query.isLoading && (
        <div className="space-y-4">
          <SkeletonBlock h="h-7" w="w-1/2" />
          <SkeletonBlock h="h-14" />
          <SkeletonCards count={4} />
        </div>
      )}

      {query.error && (
        <ErrorState error={query.error} onRetry={() => { void query.refetch(); }} />
      )}

      {data && (
        <>
          <section className="app-hero-worker rounded-xl p-5 lg:flex lg:items-center lg:justify-between lg:gap-8 lg:p-7">
            <div className="min-w-0">
              <h2 className="text-xl font-semibold text-white lg:text-3xl">
                {t('wDashboard.hello', { name: firstName })}
              </h2>
              <p className="mt-1 text-xs text-white/80">{formatEmployeeCode(data.employee.employeeCode)}</p>
            </div>
            <Button
              fullWidth
              size="lg"
              className="mt-4 min-h-14 !border-white !bg-white !text-[#b5171d] lg:mt-0 lg:!w-auto lg:min-w-[240px]"
              onClick={() => navigate('/worker/add')}
            >
              {t('wDashboard.add')}
            </Button>
          </section>

          {data.counts.myWork === 0 && data.recent.length === 0 ? (
            <Section>
              <EmptyState
                title={t('wDashboard.emptyFirst')}
                action={
                  <Link className="text-sm font-semibold text-primary underline" to="/worker/add">
                    {t('wDashboard.add')}
                  </Link>
                }
              />
            </Section>
          ) : (
            <>
              <Section>
                <div className="grid grid-cols-2 gap-3">
                  {countTiles.map((tile) => (
                    <Link
                      key={tile.key}
                      to={tile.href}
                      className={`touch rounded-lg border border-line bg-surface p-4 ${tile.tone}`}
                    >
                      <p className="text-xs text-muted">{tile.label}</p>
                      <p className={`mt-1 text-2xl tabular ${tile.key === 'changes' && tile.value > 0 ? 'font-bold' : 'font-semibold'} text-ink`}>
                        {tile.value}
                      </p>
                    </Link>
                  ))}
                </div>
                <p className="mt-3 text-xs text-muted">
                  {t('wDashboard.total')}:{' '}
                  <Link className="font-semibold text-primary underline" to="/worker/work">
                    {data.counts.myWork}
                  </Link>
                </p>
              </Section>

              {data.changesRequested.length > 0 && (
                <Section title={t('wDashboard.attention')}>
                  <div className="space-y-3">
                    {data.changesRequested.slice(0, 5).map((item) => (
                      <div key={item.id} className="rounded-lg border border-line p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong>{item.entryNo}</strong>
                          <span className="text-xs text-muted">{formatDate(item.workDate)}</span>
                        </div>
                        <p className="mt-1 text-sm">{item.site.name}</p>
                        <p className="mt-2 line-clamp-2 text-sm text-muted">{item.reviewReason}</p>
                        <Link
                          className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline"
                          to={`/worker/work/${item.id}/edit`}
                        >
                          {t('wDashboard.editResubmit')}
                        </Link>
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              <Section title={t('wDashboard.expenses')}>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <p className="text-xs text-muted">{t('wDashboard.total')}</p>
                    <Money paise={data.expense.totalPaise} strong />
                  </div>
                  <div>
                    <p className="text-xs text-muted">{t('wDashboard.verified')}</p>
                    <Money paise={data.expense.verifiedPaise} tone="ok" />
                  </div>
                  <div>
                    <p className="text-xs text-muted">{t('wDashboard.pending')}</p>
                    <Money paise={data.expense.pendingPaise} tone="muted" />
                  </div>
                </div>
                <Link className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline" to="/worker/expenses">
                  {t('wDashboard.myExpenses')}
                </Link>
              </Section>

              <Section
                title={t('wDashboard.recent')}
                actions={
                  <Link className="text-sm font-semibold text-primary" to="/worker/work">
                    {t('wDashboard.seeAll')}
                  </Link>
                }
              >
                <div className="space-y-2">
                  {data.recent.slice(0, 5).map((item) => (
                    <WorkCard key={item.id} item={item} />
                  ))}
                </div>
              </Section>

              {data.salary && (
                <Link to="/worker/salary" className="block rounded-lg border border-line bg-surface p-4">
                  <p className="text-xs text-muted">{t('wDashboard.salary')}</p>
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <strong>{formatMonth(data.salary.periodMonth)}</strong>
                    <Money paise={data.salary.amountPaise} strong />
                  </div>
                  <div className="mt-2">
                    <StatusBadge kind="salary" status={data.salary.status} />
                  </div>
                </Link>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}