import { categoryText } from '../../lib/categories';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import type { ExpenseListItem } from '../../api/types';
import { useT } from '../../i18n';
import { useQueryParams } from '../../lib/useQueryParams';
import { formatDate } from '../../lib/format';
import { PageHeader } from '../../components/data/PageHeader';
import { SummaryStrip } from '../../components/data/SummaryStrip';
import { StatusBadge } from '../../components/data/StatusBadge';
import { Money } from '../../components/data/Money';
import { Pagination } from '../../components/data/Pagination';
import { EmptyState, ErrorState, SkeletonCards } from '../../components/data/States';
import { Select } from '../../components/ui/fields/Select';
import { DateInput } from '../../components/ui/fields/DateInput';

const defaults = {
  status: '',
  siteId: '',
  category: '',
  from: '',
  to: '',
  page: '1',
};

export function MyExpensesPage() {
  const { t } = useT();

  useEffect(() => {
    document.title = `${t('wExpenses.title')} | Moraya`;
  }, [t]);

  const [params, setParams] = useQueryParams(defaults);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const page = Number(params.page) || 1;

  const query = useQuery({
    queryKey: ['wk', 'expenses', 'list', params],
    queryFn: () => api.getList<ExpenseListItem>('/worker/expenses', {
      status: params.status || undefined,
      siteId: params.siteId || undefined,
      category: params.category || undefined,
      from: params.from || undefined,
      to: params.to || undefined,
      page,
      pageSize: 25,
    }),
    placeholderData: (old) => old,
  });

  const totals = query.data?.meta.totals ?? {};

  return (
    <div className="mx-auto max-w-3xl lg:max-w-4xl space-y-4">
      <PageHeader title={t('wExpenses.title')} />

      <SummaryStrip
        items={[
          {
            label: t('wExpenses.total'),
            value: <Money paise={totals.totalPaise ?? 0} strong />,
          },
          {
            label: t('wExpenses.verified'),
            value: <Money paise={totals.verifiedPaise ?? 0} tone="ok" />,
            tone: 'ok',
          },
          {
            label: t('wExpenses.pending'),
            value: <Money paise={totals.pendingPaise ?? 0} tone="muted" />,
            tone: 'warn',
          },
          {
            label: t('wExpenses.rejected'),
            value: (
              <Money
                paise={totals.rejectedPaise ?? 0}
                tone={(totals.rejectedPaise ?? 0) > 0 ? 'bad' : 'default'}
              />
            ),
            tone: (totals.rejectedPaise ?? 0) > 0 ? 'bad' : 'default',
          },
        ]}
      />

      <ButtonFilter
        label={t('wExpenses.filters')}
        open={filtersOpen}
        onToggle={() => setFiltersOpen((v) => !v)}
      />

      {filtersOpen && (
        <div className="grid gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-4">
          <Select
            aria-label={t('common.status')}
            value={params.status}
            onChange={(status) => setParams({ status })}
            options={[
              { value: '', label: t('common.all') },
              ...['PENDING_VERIFICATION', 'VERIFIED', 'CHANGES_REQUESTED', 'REJECTED', 'DRAFT', 'CANCELLED']
                .map((v) => ({ value: v, label: t(`status.${v}`) })),
            ]}
          />

          <Select
            aria-label={t('wAdd.category')}
            value={params.category}
            onChange={(category) => setParams({ category })}
            options={[
              { value: '', label: t('common.all') },
              ...['TRAVEL', 'FOOD', 'TRANSPORT', 'OTHER']
                .map((v) => ({ value: v, label: t(`category.${v}`) })),
            ]}
          />

          <label className="block text-xs text-muted">
            {t('common.from')}
            <DateInput hint={t('picker.fromDate')} max={params.to || undefined} value={params.from} onChange={(from) => setParams({ from })} />
          </label>

          <label className="block text-xs text-muted">
            {t('common.to')}
            <DateInput
              hint={t('picker.toDate')}
              value={params.to}
              min={params.from || undefined}
              onChange={(to) => setParams({ to })}
            />
          </label>
        </div>
      )}

      {query.isLoading ? (
        <SkeletonCards />
      ) : query.error ? (
        <ErrorState error={query.error} onRetry={() => { void query.refetch(); }} />
      ) : query.data?.data.length ? (
        <>
          <div className="space-y-2">
            {query.data.data.map((item) => (
              <Link
                key={item.id}
                to={`/worker/expenses/${item.id}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface p-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-sm">{formatDate(item.expenseDate)}</strong>
                    <StatusBadge kind="verification" status={item.status} />
                  </div>
                  <p className="mt-1 truncate text-sm">
                    {item.site.name} · {categoryText(item, t)}
                  </p>
                  {item.remarks && (
                    <p className="mt-1 line-clamp-1 text-xs text-muted">{item.remarks}</p>
                  )}
                </div>
                <Money paise={item.amountPaise} strong />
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
        <EmptyState title={t('wExpenses.empty')} />
      )}
    </div>
  );
}

function ButtonFilter({
  label,
  open,
  onToggle,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="min-h-11 text-sm font-medium text-primary"
    >
      {label} {open ? '−' : '+'}
    </button>
  );
}