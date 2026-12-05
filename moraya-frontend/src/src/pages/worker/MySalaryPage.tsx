import { Link } from 'react-router-dom';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { SalaryDto } from '../../api/types';
import { useT } from '../../i18n';
import { formatDate, formatMonth } from '../../lib/format';
import { PageHeader } from '../../components/data/PageHeader';
import { StatusBadge } from '../../components/data/StatusBadge';
import { Money } from '../../components/data/Money';
import { Pagination } from '../../components/data/Pagination';
import { EmptyState, ErrorState, SkeletonCards } from '../../components/data/States';
import { useQueryParams } from '../../lib/useQueryParams';

const defaults = { page: '1' };

export function MySalaryPage() {
  const { t } = useT();

  useEffect(() => {
    document.title = `${t('wSalary.title')} | Moraya`;
  }, [t]);

  const [params, setParams] = useQueryParams(defaults);
  const page = Number(params.page) || 1;

  const query = useQuery({
    queryKey: ['wk', 'salary', 'list', params],
    queryFn: () => api.getList<SalaryDto>('/worker/salary', { page, pageSize: 25 }),
    placeholderData: (old) => old,
    retry: (failureCount, error) =>
      error instanceof ApiError && error.code === 'SALARY_HIDDEN'
        ? false
        : failureCount < 1,
  });

  const hidden = query.error instanceof ApiError && query.error.code === 'SALARY_HIDDEN';

  return (
    <div className="mx-auto max-w-3xl lg:max-w-4xl space-y-4">
      <PageHeader title={t('wSalary.title')} />

      {query.isLoading ? (
        <SkeletonCards />
      ) : hidden ? (
        <EmptyState title={t('wSalary.hidden')} />
      ) : query.error ? (
        <ErrorState error={query.error} onRetry={() => { void query.refetch(); }} />
      ) : query.data?.data.length ? (
        <>
          <div className="space-y-2">
            {query.data.data.map((item) => (
              <Link
                key={item.id}
                to={`/worker/salary/${item.id}`}
                className="block rounded-lg border border-line bg-surface p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{formatMonth(item.periodMonth)}</strong>
                  <StatusBadge kind="salary" status={item.status} />
                </div>
                <div className="mt-2 text-2xl font-semibold tabular">
                  <Money paise={item.amountPaise} strong />
                </div>
                <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted">
                  <span>{t('wSalary.paid')}: <Money paise={item.paidAmountPaise} /></span>
                  {item.pendingPaise > 0 && (
                    <span>{t('wSalary.pending')}: <Money paise={item.pendingPaise} /></span>
                  )}
                  {item.creditedDate && (
                    <span>{t('wSalary.credited')}: {formatDate(item.creditedDate)}</span>
                  )}
                </div>
              </Link>
            ))}
          </div>
          <Pagination
            page={page}
            pageSize={25}
            total={query.data.meta.total}
            onChange={(p) => setParams({ page: String(p) })}
          />
        </>
      ) : (
        <EmptyState title={t('wSalary.empty')} />
      )}
    </div>
  );
}