import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import { api } from '../../../api/client';
import type { ListMeta, MonthlyTotalDto } from '../../../api/types';
import { useT } from '../../../i18n';
import { formatMonth } from '../../../lib/format';
import { Money } from '../../../components/data/Money';
import { Pagination } from '../../../components/data/Pagination';
import { Section } from '../../../components/data/Section';
import { EmptyState, ErrorState, SkeletonBlock } from '../../../components/data/States';
import { formatEmployeeCode } from '../../../lib/employeeCode';

const PAGE_SIZE = 10;

interface MonthlyTotalsProps {
  filters: { employeeId: string; fromMonth: string; toMonth: string; q: string };
}

/** Salary total and advance total per employee per month, never added together. */
export function MonthlyTotals({ filters }: MonthlyTotalsProps) {
  const { t } = useT();
  const [page, setPage] = useState(1);
  const { employeeId, fromMonth, toMonth, q } = filters;

  useEffect(() => setPage(1), [employeeId, fromMonth, toMonth, q]);

  const result = useQuery({
    queryKey: ['salary', 'monthly', employeeId, fromMonth, toMonth, q, page],
    queryFn: () =>
      api.getList<MonthlyTotalDto>('/advances/monthly-summary', {
        ...filters,
        page,
        pageSize: PAGE_SIZE,
      }),
  });

  const rows = result.data?.data ?? [];
  const meta = result.data?.meta as (ListMeta & { totalsApproximate?: boolean }) | undefined;

  return (
    <Section title={t('advance.monthly')}>
      {result.isLoading ? (
        <SkeletonBlock h="h-24" />
      ) : result.error ? (
        <ErrorState error={result.error} onRetry={() => void result.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title={t('advance.monthlyEmpty')} />
      ) : (
        <div className="space-y-3">
          {meta?.totalsApproximate && <p className="text-sm text-bad">{t('advance.partial')}</p>}
          <ul className="divide-y divide-line">
            {rows.map((row) => (
              <li key={`${row.month}-${row.employee.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{row.employee.name}</p>
                  <p className="text-xs text-muted">{formatEmployeeCode(row.employee.employeeCode)} · {formatMonth(row.month)}</p>
                </div>
                <dl className="grid grid-cols-2 gap-4 text-right">
                  <div>
                    <dt className="text-xs text-muted">{t('advance.salaryTotal')}</dt>
                    <dd><Money paise={row.salaryTotalPaise} strong /></dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{t('advance.total')}</dt>
                    <dd><Money paise={row.advanceTotalPaise} /></dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={PAGE_SIZE} total={meta?.total ?? 0} onChange={setPage} />
        </div>
      )}
    </Section>
  );
}
