import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import type { SiteStatus } from '../../api/types';
import { useT } from '../../i18n';
import { useQueryParams } from '../../lib/useQueryParams';
import { useDebounced } from '../../lib/useDebounced';
import { formatDate } from '../../lib/format';
import { PageHeader } from '../../components/data/PageHeader';
import { StatusBadge } from '../../components/data/StatusBadge';
import { Pagination } from '../../components/data/Pagination';
import { EmptyState, ErrorState, SkeletonCards } from '../../components/data/States';
import { SegmentedControl } from '../../components/ui/fields/SegmentedControl';
import { ChipScroller } from '../../components/ui/fields/ChipScroller';
import { TextInput } from '../../components/ui/fields/TextInput';

interface WorkerSiteRow {
  id: string;
  name: string;
  location: string | null;
  clientName: string | null;
  status: SiteStatus;
  lastWorkDate: string | null;
  myVerifiedWorkCount: number;
}

const defaults = { q: '', status: '', page: '1' };

export function MySitesPage() {
  const { t } = useT();

  useEffect(() => {
    document.title = `${t('wSites.title')} | Moraya`;
  }, [t]);

  const [params, setParams] = useQueryParams(defaults);
  const [search, setSearch] = useState(params.q);
  const q = useDebounced(search, 400);
  const page = Number(params.page) || 1;

  const query = useQuery({
    queryKey: ['wk', 'sites', 'list', { ...params, q }],
    queryFn: () => api.getList<WorkerSiteRow>('/worker/sites', {
      q: q || undefined,
      status: params.status || undefined,
      page,
      pageSize: 25,
    }),
    placeholderData: (old) => old,
  });

  const chips = [
    { value: '', label: t('wSites.chips.all') },
    { value: 'ACTIVE', label: t('wSites.chips.active') },
    { value: 'COMPLETED', label: t('wSites.chips.completed') },
    { value: 'INACTIVE', label: t('wSites.chips.inactive') },
  ];

  return (
    <div className="mx-auto max-w-3xl lg:max-w-4xl space-y-4">
      <PageHeader title={t('wSites.title')} />

      <TextInput
        value={search}
        onChange={(e) => {
          setSearch(e.currentTarget.value);
          setParams({ q: e.currentTarget.value });
        }}
        placeholder={t('wSites.searchPlaceholder')}
        aria-label={t('wSites.searchPlaceholder')}
      />

      <ChipScroller>
          <SegmentedControl
            value={params.status}
            onChange={(status) => setParams({ status })}
            options={chips}
            className="app-chips"
          />
        </ChipScroller>

      {query.isLoading ? (
        <SkeletonCards />
      ) : query.error ? (
        <ErrorState error={query.error} onRetry={() => { void query.refetch(); }} />
      ) : query.data?.data.length ? (
        <>
          <div className="space-y-2">
            {query.data.data.map((site) => (
              <Link
                key={site.id}
                to={`/worker/sites/${site.id}`}
                className="block rounded-lg border border-line bg-surface p-4 hover:bg-neutral-soft"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{site.name}</strong>
                  <StatusBadge kind="site" status={site.status} />
                </div>
                <p className="mt-1 text-sm">{site.location || '—'}</p>
                <p className="mt-1 text-xs text-muted">{site.clientName || '—'}</p>
                <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-muted">
                  <span>
                    {t('wSites.lastWork')}:{' '}
                    {site.lastWorkDate ? formatDate(site.lastWorkDate) : t('wSites.noWork')}
                  </span>
                  <span>{t('wSites.visits')}: {site.myVerifiedWorkCount}</span>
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
        <EmptyState title={t('wSites.empty')} />
      )}
    </div>
  );
}