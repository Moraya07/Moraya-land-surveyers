import { Link, useParams } from 'react-router-dom';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { SalaryDto } from '../../api/types';
import { useT } from '../../i18n';
import { formatDate, formatMonth } from '../../lib/format';
import { PageHeader } from '../../components/data/PageHeader';
import { Section } from '../../components/data/Section';
import { KeyValueList } from '../../components/data/KeyValueList';
import { StatusBadge } from '../../components/data/StatusBadge';
import { Money } from '../../components/data/Money';
import { EmptyState, ErrorState, SkeletonBlock } from '../../components/data/States';
import { formatEmployeeCode } from '../../lib/employeeCode';

export function WorkerSalaryDetailsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { t } = useT();

  useEffect(() => {
    document.title = `${t('wSalaryDetails.title')} | Moraya`;
  }, [t]);

  const query = useQuery({
    queryKey: ['wk', 'salary', 'detail', id],
    queryFn: () => api.get<SalaryDto>(`/worker/salary/${id}`),
    enabled: Boolean(id),
    retry: (n, error) =>
      error instanceof ApiError && error.code === 'SALARY_HIDDEN'
        ? false
        : n < 1,
  });

  const item = query.data;
  const hidden = query.error instanceof ApiError && query.error.code === 'SALARY_HIDDEN';

  if (query.isLoading) return <SkeletonBlock h="h-48" />;

  if (hidden) {
    return (
      <EmptyState
        title={t('wSalaryDetails.hidden')}
        action={<Link to="/worker" className="text-sm text-primary underline">{t('common.goHome')}</Link>}
      />
    );
  }

  if (query.error instanceof ApiError && query.error.status === 404) {
    return (
      <EmptyState
        title={t('common.notFoundTitle')}
        action={<Link to="/worker/salary" className="text-primary underline">{t('common.back')}</Link>}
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
        title={formatMonth(item.periodMonth)}
        actions={<StatusBadge kind="salary" status={item.status} />}
        backTo="/worker/salary"
      />

      <Section>
        <p className="text-xs text-muted">{t('wSalaryDetails.fields.amount')}</p>
        <p className="mt-1 text-2xl font-semibold tabular">
          <Money paise={item.amountPaise} strong />
        </p>
      </Section>

      <Section title={t('wSalaryDetails.title')}>
        <KeyValueList
          items={[
            { label: t('wSalaryDetails.fields.employeeId'), value: formatEmployeeCode(item.employee.employeeCode) },
            { label: t('wSalaryDetails.fields.amount'), value: <Money paise={item.amountPaise} /> },
            { label: t('wSalaryDetails.fields.paid'), value: <Money paise={item.paidAmountPaise} /> },
            { label: t('wSalaryDetails.fields.pending'), value: <Money paise={item.pendingPaise} /> },
            {
              label: t('wSalaryDetails.fields.credited'),
              value: item.creditedDate ? formatDate(item.creditedDate) : '—',
            },
            { label: t('wSalaryDetails.fields.remarks'), value: item.remarks },
          ]}
        />
      </Section>
    </div>
  );
}