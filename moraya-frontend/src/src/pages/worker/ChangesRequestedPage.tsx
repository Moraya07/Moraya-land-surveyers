import { Link, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import type { WorkEntryListItem } from '../../api/types';
import { useT } from '../../i18n';
import { formatDate } from '../../lib/format';
import { PageHeader } from '../../components/data/PageHeader';
import { SkeletonCards, ErrorState, EmptyState } from '../../components/data/States';
import { Button } from '../../components/ui/Button';

export function ChangesRequestedPage() {
  const { t } = useT();
  useEffect(() => {
    document.title = `${t('wChanges.title')} | Moraya`;
  }, [t]);

  const navigate = useNavigate();
  const query = useQuery({
    queryKey: ['wk', 'work', 'changes'],
    queryFn: () => api.getList<WorkEntryListItem & { myRole: 'SURVEYOR' | 'ASSISTANT' }>(
      '/worker/work',
      { status: 'CHANGES_REQUESTED', pageSize: 50, page: 1 },
    ),
  });

  const rows = (query.data?.data ?? []).filter((item) => item.myRole !== 'ASSISTANT');

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t('wChanges.title')} backTo="/worker" />

      {query.isLoading ? (
        <SkeletonCards />
      ) : query.error ? (
        <ErrorState error={query.error} onRetry={() => { void query.refetch(); }} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={t('wChanges.empty')}
          action={
            <Link className="text-sm font-semibold text-primary underline" to="/worker/work">
              {t('wChanges.myWork')}
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {rows.map((item) => (
            <article key={item.id} className="rounded-lg border border-line bg-surface p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <strong>{item.entryNo}</strong>
                <span className="text-xs text-muted">{formatDate(item.workDate)}</span>
              </div>
              <p className="mt-1 text-sm">{item.site.name}</p>
              <div className="mt-3 rounded-md border border-info bg-info-soft p-3">
                <p className="text-xs font-semibold text-info">{t('wChanges.reasonLabel')}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{item.reviewReason ?? '—'}</p>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button onClick={() => navigate(`/worker/work/${item.id}/edit`)}>
                  {t('wChanges.editResubmit')}
                </Button>
                <Button variant="secondary" onClick={() => navigate(`/worker/work/${item.id}`)}>
                  {t('wChanges.view')}
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}