import { categoryText } from '../../lib/categories';
import { Link, useParams } from 'react-router-dom';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import type { ExpenseListItem } from '../../api/types';
import { ApiError } from '../../api/errors';
import { useT } from '../../i18n';
import { formatDate, formatDateTime } from '../../lib/format';
import { PageHeader } from '../../components/data/PageHeader';
import { Section } from '../../components/data/Section';
import { KeyValueList } from '../../components/data/KeyValueList';
import { StatusBadge } from '../../components/data/StatusBadge';
import { Money } from '../../components/data/Money';
import { ErrorState, SkeletonBlock, EmptyState } from '../../components/data/States';

export function WorkerExpenseDetailsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { t } = useT();

  useEffect(() => {
    document.title = `${t('wExpenseDetails.title')} | Moraya`;
  }, [t]);

  const query = useQuery({
    queryKey: ['wk', 'expenses', 'detail', id],
    queryFn: () => api.get<ExpenseListItem>(`/worker/expenses/${id}`),
    enabled: Boolean(id),
  });

  const item = query.data;

  if (query.isLoading) return <SkeletonBlock h="h-48" />;

  if (query.error instanceof ApiError && query.error.status === 404) {
    return (
      <EmptyState
        title={t('common.notFoundTitle')}
        action={<Link to="/worker/expenses" className="text-primary underline">{t('common.back')}</Link>}
      />
    );
  }

  if (query.error) {
    return <ErrorState error={query.error} onRetry={() => { void query.refetch(); }} />;
  }

  if (!item) return <EmptyState title={t('common.notFoundTitle')} />;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        title={item.expenseNo}
        actions={<StatusBadge kind="verification" status={item.status} />}
        backTo="/worker/expenses"
      />

      <Section>
        <p className="text-xs text-muted">{t('wExpenseDetails.fields.amount')}</p>
        <p className="mt-1 text-2xl font-semibold tabular">
          <Money paise={item.amountPaise} strong />
        </p>
      </Section>

      {item.voidReason && (
        <div className="rounded-md border border-bad bg-bad-soft p-3 text-sm text-bad">
          {t('wExpenseDetails.voided')}: {item.voidReason}
        </div>
      )}

      <Section title={t('wExpenseDetails.title')}>
        <KeyValueList
          items={[
            { label: t('wExpenseDetails.fields.date'), value: formatDate(item.expenseDate) },
            { label: t('wExpenseDetails.fields.site'), value: item.site.name },
            { label: t('wExpenseDetails.fields.category'), value: categoryText(item, t) },
            { label: t('wExpenseDetails.fields.note'), value: item.remarks },
            {
              label: t('wExpenseDetails.fields.workEntry'),
              value: (
                <Link className="text-primary underline" to={`/worker/work/${item.workEntryId}`}>
                  {item.workEntryNo}
                </Link>
              ),
            },
            {
              label: t('wExpenseDetails.fields.verifiedAt'),
              value: item.verifiedAt ? formatDateTime(item.verifiedAt) : '—',
            },
          ]}
        />
      </Section>
    </div>
  );
}