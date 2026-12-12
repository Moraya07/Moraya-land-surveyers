import { categoryText } from '../../lib/categories';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import type { WorkEntryListItem } from '../../api/types';
import { useT } from '../../i18n';
import { useQueryParams } from '../../lib/useQueryParams';
import { useDebounced } from '../../lib/useDebounced';
import { formatDate, formatTime } from '../../lib/format';
import { PageHeader } from '../../components/data/PageHeader';
import { StatusBadge } from '../../components/data/StatusBadge';
import { Money } from '../../components/data/Money';
import { Pagination } from '../../components/data/Pagination';
import { SkeletonCards, ErrorState, EmptyState } from '../../components/data/States';
import { SegmentedControl } from '../../components/ui/fields/SegmentedControl';
import { ChipScroller } from '../../components/ui/fields/ChipScroller';
import { TextInput } from '../../components/ui/fields/TextInput';
import { DateInput } from '../../components/ui/fields/DateInput';

interface WorkRow extends WorkEntryListItem {
  myRole: 'SURVEYOR' | 'ASSISTANT';
}

const defaults = { status: '', siteId: '', from: '', to: '', q: '', page: '1' };

export function MyWorkPage() {
  const { t } = useT();
  useEffect(() => {
    document.title = `${t('wWork.title')} | Moraya`;
  }, [t]);

  const [params, setParams] = useQueryParams(defaults);
  const [more, setMore] = useState(false);
  const [search, setSearch] = useState(params.q);
  const q = useDebounced(search, 400);
  const page = Number(params.page) || 1;

  const query = useQuery({
    queryKey: ['wk', 'work', 'list', { ...params, q }],
    queryFn: () => api.getList<WorkRow>('/worker/work', {
      status: params.status || undefined,
      siteId: params.siteId || undefined,
      from: params.from || undefined,
      to: params.to || undefined,
      q: q || undefined,
      page,
      pageSize: 25,
    }),
    placeholderData: (previous) => previous,
  });

  const options = [
    { value: '', label: t('wWork.chips.all') },
    { value: 'PENDING_VERIFICATION', label: t('wWork.chips.pending') },
    { value: 'CHANGES_REQUESTED', label: t('wWork.chips.changes') },
    { value: 'VERIFIED', label: t('wWork.chips.verified') },
    { value: 'REJECTED', label: t('wWork.chips.rejected') },
    { value: 'DRAFT', label: t('wWork.chips.drafts') },
    { value: 'CANCELLED', label: t('wWork.chips.cancelled') },
  ];

  return (
    <div className="mx-auto max-w-3xl lg:max-w-4xl space-y-4">
      <PageHeader title={t('wWork.title')} />

      <ChipScroller>
          <SegmentedControl
            value={params.status}
            onChange={(status) => setParams({ status, page: '1' })}
            options={options}
            className="app-chips"
          />
        </ChipScroller>

      <button
        type="button"
        className="min-h-11 text-sm font-medium text-primary"
        onClick={() => setMore((v) => !v)}
        aria-expanded={more}
      >
        {t('wWork.moreFilters')} {more ? '−' : '+'}
      </button>

      {more && (
        <div className="grid gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-3">
          <TextInput
            aria-label={t('wWork.entrySearch')}
            placeholder={t('wWork.entrySearch')}
            value={search}
            onChange={(e) => {
              setSearch(e.currentTarget.value);
              setParams({ q: e.currentTarget.value, page: '1' });
            }}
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
              onChange={(to) => setParams({ to })}
              min={params.from || undefined}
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
            {query.data.data.map((row) => (
              <Link
                key={row.id}
                to={`/worker/work/${row.id}`}
                className="block rounded-lg border border-line bg-surface p-4 hover:bg-neutral-soft"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{row.entryNo}</strong>
                  <StatusBadge kind="verification" status={row.status} />
                </div>
                <p className="mt-2 text-sm">{row.site.name}</p>
                <p className="mt-1 text-xs text-muted">
                  {formatDate(row.workDate)} · {formatTime(row.workTime)}
                </p>
                <span className="mt-2 inline-flex rounded-full bg-neutral-soft px-2 py-1 text-xs text-muted">
                  {row.myRole === 'ASSISTANT' ? t('wWork.asAssistant') : t('wWork.asSurveyor')}
                </span>
                {row.expense && (
                  <div className="mt-2 flex items-center gap-2 text-sm">
                    <Money paise={row.expense.amountPaise} />
                    <span className="text-xs text-muted">{categoryText(row.expense, t)}</span>
                  </div>
                )}
                {(row.status === 'CHANGES_REQUESTED' || row.status === 'REJECTED') && row.reviewReason && (
                  <p className="mt-2 line-clamp-2 text-sm text-muted">{row.reviewReason}</p>
                )}
              </Link>
            ))}
          </div>
          <Pagination
            page={page}
            pageSize={25}
            total={query.data.meta.total}
            onChange={(next) => setParams({ page: String(next) })}
          />
        </>
      ) : (
        <EmptyState
          title={t('wWork.empty')}
          action={
            params.status === '' ? (
              <Link className="text-sm font-semibold text-primary underline" to="/worker/add">
                {t('wWork.add')}
              </Link>
            ) : undefined
          }
        />
      )}
    </div>
  );
}