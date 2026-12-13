import { categoryText } from '../../../lib/categories';
import { MobileFilters } from '../../../components/data/MobileFilters';
import { useMemo, useState, type SyntheticEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';

import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type { ListMeta, SiteDto, WorkEntryListItem } from '../../../api/types';
import { DateText } from '../../../components/data/DateText';
import { EmptyState, ErrorState, SkeletonCards } from '../../../components/data/States';
import { Money } from '../../../components/data/Money';
import { PageHeader } from '../../../components/data/PageHeader';
import { Pagination } from '../../../components/data/Pagination';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Dialog } from '../../../components/ui/Dialog';
import { Checkbox } from '../../../components/ui/fields/Checkbox';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { SearchSelect } from '../../../components/ui/fields/SearchSelect';
import { useT } from '../../../i18n';
import { useToast } from '../../../components/ui/Toast';
import { useDebounced } from '../../../lib/useDebounced';
import { useQueryParams } from '../../../lib/useQueryParams';
import { ReasonDialog } from '../../../components/ui/ReasonDialog';
import { formatEmployeeCode } from '../../../lib/employeeCode';
import { withReturnTo } from '../../../lib/returnTo';
import { useAuth } from '../../../api/session';

const PAGE_SIZE = 25;
const DEFAULT_PARAMS = { siteId: '', employeeId: '', from: '', to: '', page: '1' };

interface EmployeeLookup {
  id: string;
  name: string;
  employeeCode: string;
  designation: string;
}

interface QueueItem extends WorkEntryListItem {
  canVerify: boolean;
}

interface BulkResult {
  approved: string[];
  failed: { id: string; code: string; message: string }[];
}

type ReviewAction = 'approve' | 'request-changes' | 'reject';

function safePage(value: string): number {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

export function ApprovalsPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const { can } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [params, setParams] = useQueryParams(DEFAULT_PARAMS);
  const [siteSearch, setSiteSearch] = useState('');
  const debouncedSiteSearch = useDebounced(siteSearch.trim(), 300);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [target, setTarget] = useState<QueueItem | null>(null);
  const [action, setAction] = useState<ReviewAction | null>(null);
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [bulkFailures, setBulkFailures] = useState<BulkResult['failed']>([]);

  const page = safePage(params.page);

  const employeeQuery = useQuery({
    queryKey: ['employees', 'lookup'],
    queryFn: () => api.get<EmployeeLookup[]>('/employees/lookup'),
    staleTime: 5 * 60 * 1000,
  });

  const sitesQuery = useQuery({
    queryKey: ['sites', 'search', debouncedSiteSearch],
    queryFn: () =>
      api.getList<SiteDto>('/sites', {
        q: debouncedSiteSearch || undefined,
        pageSize: 20,
        page: 1,
      }),
    staleTime: 30_000,
  });

  const selectedSiteQuery = useQuery({
    queryKey: ['sites', 'detail', params.siteId],
    queryFn: () => api.get<SiteDto>(`/sites/${params.siteId}`),
    enabled: Boolean(params.siteId),
    staleTime: 5 * 60 * 1000,
  });

  const siteItems = useMemo(() => {
    const rows = sitesQuery.data?.data ?? [];

    return selectedSiteQuery.data &&
      !rows.some((site) => site.id === selectedSiteQuery.data?.id)
      ? [selectedSiteQuery.data, ...rows]
      : rows;
  }, [sitesQuery.data, selectedSiteQuery.data]);

  const requestParams = useMemo(
    () => ({
      ...(params.siteId ? { siteId: params.siteId } : {}),
      ...(params.employeeId ? { employeeId: params.employeeId } : {}),
      ...(params.from ? { from: params.from } : {}),
      ...(params.to ? { to: params.to } : {}),
      page,
      pageSize: PAGE_SIZE,
    }),
    [params.siteId, params.employeeId, params.from, params.to, page],
  );

  const queueQuery = useQuery({
    queryKey: ['approvals', 'list', requestParams],
    queryFn: () => api.getList<QueueItem>('/verification/queue', requestParams),
    placeholderData: (previous) => previous,
  });

  const rows = queueQuery.data?.data ?? [];

  const rowById = useMemo(
    () => new Map(rows.map((row) => [row.id, row])),
    [rows],
  );

  const reviewMutation = useMutation({
    mutationFn: async (input: {
      entry: QueueItem;
      action: ReviewAction;
      reason?: string;
    }) => {
      const path = `/work-entries/${input.entry.id}/${input.action}`;

      return api.post<unknown>(
        path,
        input.action === 'approve' ? {} : { reason: input.reason },
      );
    },
    onSuccess: async (_data, variables) => {
      toast.success(
        variables.action === 'approve'
          ? t('approvals.approved')
          : variables.action === 'reject'
            ? t('approvals.rejectedDone')
            : t('approvals.changesRequested'),
      );

      setTarget(null);
      setAction(null);

      await invalidate(
        queryClient,
        'approvals',
        'work',
        'expenses',
        'dashboard',
      );
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t('errors.generic'),
      );
    },
  });

  const bulkMutation = useMutation({
    mutationFn: (ids: string[]) =>
      api.post<BulkResult>('/verification/bulk-approve', { ids }),
    onSuccess: async (result) => {
      setSelectedIds([]);
      setSelectMode(false);
      setBulkConfirmOpen(false);

      toast.success(
        t('approvals.result', {
          approved: result.approved.length,
          failed: result.failed.length,
        }),
      );

      setBulkFailures(result.failed);

      await invalidate(
        queryClient,
        'approvals',
        'work',
        'expenses',
        'dashboard',
      );
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t('errors.generic'),
      );
    },
  });

  function toggleSelected(id: string, checked: boolean) {
    setSelectedIds((current) =>
      checked
        ? [...current, id].slice(0, 10)
        : current.filter((value) => value !== id),
    );
  }

  function beginAction(entry: QueueItem, nextAction: ReviewAction) {
    setTarget(entry);
    setAction(nextAction);
  }

  function closeReview() {
    if (!reviewMutation.isPending) {
      setTarget(null);
      setAction(null);
    }
  }

  function submitReason(reason: string) {
    if (!target || !action || action === 'approve') return;

    reviewMutation.mutate({
      entry: target,
      action,
      reason,
    });
  }

  const selectedCanVerifyCount = rows.filter(
    (row) => row.canVerify,
  ).length;

  const stop = (event: SyntheticEvent) => event.stopPropagation();

  function renderCheckbox(entry: QueueItem) {
    if (!selectMode || !entry.canVerify) return null;

    const isSelected = selectedIds.includes(entry.id);
    const atLimit = selectedIds.length >= 10 && !isSelected;

    return (
      <div onClick={stop} onKeyDown={stop}>
        <Checkbox
          checked={isSelected}
          onChange={(checked) => toggleSelected(entry.id, checked)}
          disabled={atLimit}
          label=""
        />
      </div>
    );
  }

  function renderActions(entry: QueueItem, align: 'start' | 'end') {
    return (
      <div
        onClick={stop}
        onKeyDown={stop}
        className={`flex flex-wrap gap-2 ${
          align === 'end' ? 'justify-end' : ''
        }`}
      >
        <Button
          variant="secondary"
          size="sm"
          onClick={() => navigate(`/admin/work/${entry.id}`)}
        >
          {t('approvals.view')}
        </Button>

        {can('verification') && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              navigate(
                withReturnTo(
                  `/admin/work/${entry.id}/edit`,
                  // Back to this list with the same filters and page.
                  `${location.pathname}${location.search}`,
                ),
              )
            }
          >
            {t('approvals.edit')}
          </Button>
        )}

        <Button
          size="sm"
          disabled={!entry.canVerify}
          onClick={() => beginAction(entry, 'approve')}
        >
          {t('approvals.approve')}
        </Button>

        <Button
          variant="secondary"
          size="sm"
          disabled={!entry.canVerify}
          onClick={() => beginAction(entry, 'request-changes')}
        >
          {t('approvals.requestChanges')}
        </Button>

        <Button
          variant="danger"
          size="sm"
          disabled={!entry.canVerify}
          onClick={() => beginAction(entry, 'reject')}
        >
          {t('approvals.reject')}
        </Button>
      </div>
    );
  }

  const ownBadge = (
    <span className="inline-flex rounded-full bg-neutral-soft px-2.5 py-1 text-xs font-medium text-muted">
      {t('approvals.own')}
    </span>
  );

  function renderEntry(entry: QueueItem) {
    const checkbox = renderCheckbox(entry);

    return (
      <article
        key={entry.id}
        className="rounded-xl border border-line bg-surface p-4 shadow-sm"
      >
        <div className="flex items-start gap-3">
          {checkbox && <div className="pt-1">{checkbox}</div>}

          <div className="min-w-0 flex-1 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-ink">{entry.surveyor.name}</p>
                <p className="text-xs text-muted">
                  {formatEmployeeCode(entry.surveyor.employeeCode)} · {entry.entryNo}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!entry.canVerify && ownBadge}
                {entry.editedBy && (
                  <span className="inline-flex rounded-full bg-info-soft px-2.5 py-1 text-xs font-medium text-info">
                    {t('approvals.edited')}
                  </span>
                )}
                <StatusBadge kind="verification" status={entry.status} />
              </div>
            </div>

            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
              <div className="min-w-0">
                <dt className="text-xs text-muted">{t('common.site')}</dt>
                <dd className="font-medium text-ink">{entry.site.name}</dd>
                <dd className="text-xs text-muted">{entry.site.clientName}</dd>
              </div>

              <div className="min-w-0">
                <dt className="text-xs text-muted">{t('approvals.dateTime')}</dt>
                <dd className="text-ink">
                  <DateText
                    value={`${entry.workDate}T${entry.workTime}`}
                    withTime
                  />
                </dd>
                <dd className="text-xs text-muted">
                  {t('approvals.submitted')}:{' '}
                  <DateText value={entry.submittedAt} withTime />
                </dd>
              </div>

              <div className="min-w-0">
                <dt className="text-xs text-muted">{t('approvals.assistant')}</dt>
                <dd className="text-ink">{entry.assistant?.name ?? '—'}</dd>
              </div>

              <div className="min-w-0">
                <dt className="text-xs text-muted">{t('approvals.expense')}</dt>
                <dd className="text-ink">
                  <Money paise={entry.expense?.amountPaise} />
                </dd>
                {entry.expense && (
                  <dd className="text-xs text-muted">
                    {categoryText(entry.expense, t)}
                  </dd>
                )}
              </div>
            </dl>

            {entry.remarks && (
              <p className="line-clamp-2 text-sm text-muted">{entry.remarks}</p>
            )}

            {entry.editedBy && (
              <p className="text-xs text-muted">
                {t('approvals.edited')}:{' '}
                {entry.editedBy.name}
                {entry.editedAt && (
                  <>
                    {' · '}
                    <DateText value={entry.editedAt} withTime />
                  </>
                )}
              </p>
            )}

            <div className="border-t border-line pt-3">
              {renderActions(entry, 'start')}
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <div className="space-y-4 pb-24">
      <PageHeader
        title={`${t('approvals.title')} (${queueQuery.data?.meta.total ?? 0})`}
        actions={[
          <Button
            key="select"
            variant={selectMode ? 'secondary' : 'primary'}
            onClick={() => {
              setSelectMode((value) => !value);
              setSelectedIds([]);
            }}
          >
            {selectMode ? t('common.cancel') : t('approvals.select')}
          </Button>,
        ]}
      />

      <MobileFilters active={Boolean(params.siteId || params.employeeId || params.from || params.to)}>
      <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3 sm:flex-row sm:flex-wrap">
        <div className="w-full sm:w-64">
          <SearchSelect<SiteDto>
            value={params.siteId || null}
            onChange={(value) => setParams({ siteId: value ?? '' })}
            items={siteItems}
            getId={(site) => site.id}
            getLabel={(site) => site.name}
            getSublabel={(site) => `${site.location} · ${site.clientName}`}
            onSearch={setSiteSearch}
            loading={sitesQuery.isFetching || selectedSiteQuery.isFetching}
            placeholder={t('approvals.sitePlaceholder')}
            emptyText={t('approvals.noSites')}
            clearable
          />
        </div>

        <div className="w-full sm:w-64">
          <SearchSelect<EmployeeLookup>
            value={params.employeeId || null}
            onChange={(value) => setParams({ employeeId: value ?? '' })}
            items={employeeQuery.data ?? []}
            getId={(employee) => employee.id}
            getLabel={(employee) => employee.name}
            getSublabel={(employee) =>
              `${formatEmployeeCode(employee.employeeCode)} · ${employee.designation}`
            }
            loading={employeeQuery.isPending}
            placeholder={t('approvals.employeePlaceholder')}
            emptyText={t('approvals.noEmployees')}
            clearable
          />
        </div>

        <div className="w-full sm:w-40">
          <DateInput
            hint={t('picker.fromDate')}
            max={params.to || undefined}
            value={params.from}
            onChange={(value) => setParams({ from: value })}
          />
        </div>

        <div className="w-full sm:w-40">
          <DateInput
            hint={t('picker.toDate')}
            min={params.from || undefined}
            value={params.to}
            onChange={(value) => setParams({ to: value })}
          />
        </div>

        {(params.siteId ||
          params.employeeId ||
          params.from ||
          params.to) && (
          <Button
            variant="ghost"
            onClick={() => {
              setParams({ ...DEFAULT_PARAMS });
              setSiteSearch('');
            }}
          >
            {t('common.clear')}
          </Button>
        )}
      </div>
      </MobileFilters>

      {selectMode && (
        <p className="text-xs text-muted">{t('approvals.limit')}</p>
      )}

      {queueQuery.isPending ? (
        <SkeletonCards count={5} />
      ) : queueQuery.error ? (
        <ErrorState
          error={queueQuery.error}
          onRetry={() => void queueQuery.refetch()}
        />
      ) : rows.length === 0 ? (
        <EmptyState title={t('approvals.empty')} />
      ) : (
        <div className="flex flex-col gap-3">{rows.map(renderEntry)}</div>
      )}

      {queueQuery.data && (
        <Pagination
          page={(queueQuery.data.meta as ListMeta).page}
          pageSize={PAGE_SIZE}
          total={queueQuery.data.meta.total}
          onChange={(nextPage) =>
            setParams({ page: String(nextPage) })
          }
        />
      )}

      {selectMode && selectedCanVerifyCount > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(var(--tabbar-h)+var(--safe-bottom))] z-30 border-t border-line bg-surface/95 p-3 shadow-lg backdrop-blur-xl lg:bottom-0 lg:pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
          <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3">
            <p className="text-sm font-medium text-ink">
              {t('approvals.selected', { n: selectedIds.length })}
            </p>

            <Button
              disabled={selectedIds.length === 0 || bulkMutation.isPending}
              loading={bulkMutation.isPending}
              onClick={() => setBulkConfirmOpen(true)}
            >
              {t('approvals.approveSelected')}
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(target && action === 'approve')}
        title={t('approvals.confirmApprove')}
        message={t('approvals.confirmApproveMessage', {
          entry: target?.entryNo ?? '',
        })}
        confirmLabel={t('approvals.approve')}
        loading={reviewMutation.isPending}
        onConfirm={() => {
          if (target) {
            reviewMutation.mutate({
              entry: target,
              action: 'approve',
            });
          }
        }}
        onClose={closeReview}
      />

      <ReasonDialog
        open={Boolean(
          target &&
            (action === 'request-changes' || action === 'reject'),
        )}
        title={
          action === 'reject'
            ? t('approvals.rejectTitle')
            : t('approvals.requestChangesTitle')
        }
        label={t('approvals.reason')}
        minLength={5}
        maxLength={500}
        confirmLabel={
          action === 'reject'
            ? t('approvals.reject')
            : t('approvals.requestChanges')
        }
        danger={action === 'reject'}
        loading={reviewMutation.isPending}
        error={
          reviewMutation.error instanceof Error
            ? reviewMutation.error.message
            : undefined
        }
        onSubmit={submitReason}
        onClose={closeReview}
      />

      <ConfirmDialog
        open={bulkConfirmOpen}
        title={t('approvals.bulkConfirmTitle')}
        message={t('approvals.bulkConfirmMessage', {
          n: selectedIds.length,
        })}
        confirmLabel={t('approvals.approveSelected')}
        loading={bulkMutation.isPending}
        onConfirm={() => bulkMutation.mutate(selectedIds)}
        onClose={() => {
          if (!bulkMutation.isPending) {
            setBulkConfirmOpen(false);
          }
        }}
      />

      <Dialog
        open={bulkFailures.length > 0}
        onClose={() => setBulkFailures([])}
        title={t('approvals.failedTitle')}
      >
        <div className="space-y-3">
          {bulkFailures.map((failure) => (
            <div
              key={failure.id}
              className="rounded border border-line p-3"
            >
              <p className="font-medium">
                {rowById.get(failure.id)?.entryNo ?? failure.id}
              </p>
              <p className="text-sm text-muted">{failure.message}</p>
            </div>
          ))}
        </div>
      </Dialog>
    </div>
  );
}