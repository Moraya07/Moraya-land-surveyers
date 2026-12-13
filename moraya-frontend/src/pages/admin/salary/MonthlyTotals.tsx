import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import { api } from '../../../api/client';
import type { ListMeta, MonthlyGrandTotals, MonthlyTotalDto } from '../../../api/types';
import { useT } from '../../../i18n';
import { formatMonth } from '../../../lib/format';
import { Money } from '../../../components/data/Money';
import { PayingBalance } from '../../../components/data/PayingBalance';
import { Pagination } from '../../../components/data/Pagination';
import { Section } from '../../../components/data/Section';
import { EmptyState, ErrorState, SkeletonBlock } from '../../../components/data/States';
import { formatEmployeeCode } from '../../../lib/employeeCode';

const PAGE_SIZE = 10;

interface MonthlyTotalsProps {
  filters: { employeeId: string; fromMonth: string; toMonth: string; q: string };
}

type MonthlyMeta = Omit<ListMeta, 'totals'> & {
  totals?: MonthlyGrandTotals;
  totalsApproximate?: boolean;
};

/**
 * Per employee per month: Salary Total | Advance Total | Paying Balance.
 * The balance comes from the server (salary - advance) and is never hidden,
 * even when it is negative. Table on desktop, cards on mobile.
 */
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
  const meta = result.data?.meta as MonthlyMeta | undefined;
  const totals = meta?.totals;

  // When one month is chosen the totals row is the total for that whole month.
  const totalLabel =
    fromMonth && fromMonth === toMonth
      ? `${t('advance.monthTotal')} · ${formatMonth(fromMonth)}`
      : t('advance.monthTotal');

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

          {/* Desktop: table */}
          <div className="hidden overflow-x-auto rounded-lg border border-line lg:block">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead className="bg-page">
                <tr className="border-b border-line">
                  <th scope="col" className="px-4 py-3 text-xs font-semibold text-muted">
                    {t('salary.employee')}
                  </th>
                  <th scope="col" className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold text-muted">
                    {t('advance.colSalaryTotal')}
                  </th>
                  <th scope="col" className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold text-muted">
                    {t('advance.colAdvanceTotal')}
                  </th>
                  <th scope="col" className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold text-muted">
                    {t('advance.payingBalance')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={`${row.month}-${row.employee.id}`} className="border-b border-line">
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{row.employee.name}</p>
                      <p className="text-xs text-muted">
                        {formatEmployeeCode(row.employee.employeeCode)} · {formatMonth(row.month)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right"><Money paise={row.salaryTotalPaise} /></td>
                    <td className="px-4 py-3 text-right"><Money paise={row.advanceTotalPaise} /></td>
                    <td className="px-4 py-3 text-right"><PayingBalance paise={row.payingBalancePaise} /></td>
                  </tr>
                ))}
              </tbody>
              {totals && (
                <tfoot className="bg-page">
                  <tr>
                    <th scope="row" className="px-4 py-3 text-left text-sm font-semibold text-ink">
                      {totalLabel}
                    </th>
                    <td className="px-4 py-3 text-right"><Money paise={totals.salaryTotalPaise} strong /></td>
                    <td className="px-4 py-3 text-right"><Money paise={totals.advanceTotalPaise} strong /></td>
                    <td className="px-4 py-3 text-right"><PayingBalance paise={totals.payingBalancePaise} /></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {/* Mobile and tablet: cards */}
          <ul className="space-y-2 lg:hidden">
            {rows.map((row) => (
              <li
                key={`${row.month}-${row.employee.id}`}
                className="space-y-2 rounded-lg border border-line bg-surface p-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{row.employee.name}</p>
                  <p className="text-xs text-muted">
                    {formatEmployeeCode(row.employee.employeeCode)} · {formatMonth(row.month)}
                  </p>
                </div>
                <dl className="grid grid-cols-3 gap-2 text-xs">
                  <div className="min-w-0">
                    <dt className="text-muted">{t('advance.colSalaryTotal')}</dt>
                    <dd className="break-words"><Money paise={row.salaryTotalPaise} /></dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted">{t('advance.colAdvanceTotal')}</dt>
                    <dd className="break-words"><Money paise={row.advanceTotalPaise} /></dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted">{t('advance.payingBalance')}</dt>
                    <dd className="break-words"><PayingBalance paise={row.payingBalancePaise} /></dd>
                  </div>
                </dl>
              </li>
            ))}
            {totals && (
              <li className="space-y-2 rounded-lg border border-line bg-page p-3">
                <p className="text-sm font-semibold text-ink">{totalLabel}</p>
                <dl className="grid grid-cols-3 gap-2 text-xs">
                  <div className="min-w-0">
                    <dt className="text-muted">{t('advance.colSalaryTotal')}</dt>
                    <dd className="break-words"><Money paise={totals.salaryTotalPaise} strong /></dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted">{t('advance.colAdvanceTotal')}</dt>
                    <dd className="break-words"><Money paise={totals.advanceTotalPaise} strong /></dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted">{t('advance.payingBalance')}</dt>
                    <dd className="break-words"><PayingBalance paise={totals.payingBalancePaise} /></dd>
                  </div>
                </dl>
              </li>
            )}
          </ul>

          <Pagination page={page} pageSize={PAGE_SIZE} total={meta?.total ?? 0} onChange={setPage} />
        </div>
      )}
    </Section>
  );
}
