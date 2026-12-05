import { Link, useNavigate, useParams } from 'react-router-dom';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { SiteStatus, WorkEntryListItem } from '../../api/types';
import { useT } from '../../i18n';
import { useAuth } from '../../api/session';
import { formatDate } from '../../lib/format';
import { PageHeader } from '../../components/data/PageHeader';
import { Section } from '../../components/data/Section';
import { KeyValueList } from '../../components/data/KeyValueList';
import { StatusBadge } from '../../components/data/StatusBadge';
import { Money } from '../../components/data/Money';
import { Button } from '../../components/ui/Button';
import { ErrorState, SkeletonBlock, EmptyState } from '../../components/data/States';

interface SiteDetail {
  id: string;
  name: string;
  location: string | null;
  clientName: string | null;
  status: SiteStatus;
  lastWorkDate: string | null;
  myVerifiedWorkCount: number;
  recentWork: WorkEntryListItem[];
}

export function WorkerSiteDetailsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { t } = useT();
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    document.title = `${t('wSiteDetails.recent')} | Moraya`;
  }, [t]);

  const query = useQuery({
    queryKey: ['wk', 'sites', 'detail', id],
    queryFn: () => api.get<SiteDetail>(`/worker/sites/${id}`),
    enabled: Boolean(id),
  });

  const site = query.data;

  if (query.isLoading) return <SkeletonBlock h="h-48" />;

  if (query.error instanceof ApiError && query.error.status === 404) {
    return (
      <EmptyState
        title={t('common.notFoundTitle')}
        action={<Link to="/worker/sites" className="text-primary underline">{t('common.back')}</Link>}
      />
    );
  }

  if (query.error) {
    return <ErrorState error={query.error} onRetry={() => { void query.refetch(); }} />;
  }

  if (!site) return <EmptyState title={t('common.notFoundTitle')} />;

  return (
    <div className="mx-auto max-w-3xl lg:max-w-4xl space-y-4">
      <PageHeader
        title={site.name}
        actions={<StatusBadge kind="site" status={site.status} />}
        backTo="/worker/sites"
      />

      <Section>
        <KeyValueList
          columns={2}
          items={[
            { label: t('wSiteDetails.fields.location'), value: site.location },
            { label: t('wSiteDetails.fields.client'), value: site.clientName },
            {
              label: t('wSiteDetails.fields.lastWork'),
              value: site.lastWorkDate ? formatDate(site.lastWorkDate) : '—',
            },
            { label: t('wSiteDetails.fields.visits'), value: site.myVerifiedWorkCount },
          ]}
        />

        {site.status === 'ACTIVE' ? (
          <Button
            fullWidth
            className="mt-4"
            onClick={() => navigate(`/worker/add?siteId=${encodeURIComponent(site.id)}`)}
          >
            {t('wSiteDetails.addHere')}
          </Button>
        ) : (
          <p className="mt-4 text-sm text-muted">{t('wSiteDetails.notAccepting')}</p>
        )}
      </Section>

      <Section title={t('wSiteDetails.recent')}>
        <div className="space-y-2">
          {site.recentWork.length ? (
            site.recentWork.map((work) => (
              <Link
                key={work.id}
                to={`/worker/work/${work.id}`}
                className="flex items-center justify-between gap-3 rounded-md border border-line p-3"
              >
                <div>
                  <strong className="text-sm">{work.entryNo}</strong>
                  <p className="mt-1 text-xs text-muted">{formatDate(work.workDate)}</p>
                  {work.expense && work.surveyor.id === user?.employeeId && (
                    <p className="mt-1 text-xs text-muted">
                      <Money paise={work.expense.amountPaise} />
                    </p>
                  )}
                </div>
                <StatusBadge kind="verification" status={work.status} />
              </Link>
            ))
          ) : (
            <p className="py-4 text-sm text-muted">{t('wSiteDetails.none')}</p>
          )}
        </div>
      </Section>
    </div>
  );
}