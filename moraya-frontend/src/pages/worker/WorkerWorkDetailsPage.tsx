import { categoryText } from '../../lib/categories';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import type { WorkEntryDetail } from '../../api/types';
import { ApiError, friendlyError } from '../../api/errors';
import { useAuth } from '../../api/session';
import { useT } from '../../i18n';
import { formatDate, formatDateTime, formatTime } from '../../lib/format';
import { invalidate } from '../../api/invalidate';
import { useToast } from '../../components/ui/Toast';
import { PageHeader } from '../../components/data/PageHeader';
import { Section } from '../../components/data/Section';
import { KeyValueList } from '../../components/data/KeyValueList';
import { StatusBadge } from '../../components/data/StatusBadge';
import { Money } from '../../components/data/Money';
import { ErrorState, SkeletonBlock, EmptyState } from '../../components/data/States';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

export function WorkerWorkDetailsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { t } = useT();
  useEffect(() => {
    document.title = `${t('wWorkDetails.details')} | Moraya`;
  }, [t]);

  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const [cancelOpen, setCancelOpen] = useState(false);

  const query = useQuery({
    queryKey: ['wk', 'work', 'detail', id],
    queryFn: () => api.get<WorkEntryDetail>(`/worker/work/${id}`),
    enabled: Boolean(id),
  });

  const item = query.data;
  const assistantOnly = Boolean(item && item.surveyor.id !== user?.employeeId);

  const mutation = useMutation({
    mutationFn: async (action: 'submit' | 'cancel') =>
      action === 'submit'
        ? api.post<WorkEntryDetail>(`/worker/work/${id}/submit`, {})
        : api.post<WorkEntryDetail>(`/worker/work/${id}/cancel`, {}),
    onSuccess: async (_, action) => {
      toast.success(
        action === 'submit'
          ? t('wWorkDetails.submitted')
          : t('wWorkDetails.cancelled'),
      );
      await invalidate(qc, 'wk', 'dashboard', 'approvals');
      setCancelOpen(false);
      await query.refetch();
    },
    onError: (error) => {
      toast.error(friendlyError(error, t));
    },
  });

  if (query.isLoading) {
    return (
      <div className="space-y-3">
        <SkeletonBlock h="h-7" w="w-1/2" />
        <SkeletonBlock h="h-40" />
      </div>
    );
  }

  if (query.error instanceof ApiError && query.error.status === 404) {
    return (
      <EmptyState
        title={t('common.notFoundTitle')}
        action={<Link to="/worker/work" className="text-primary underline">{t('common.back')}</Link>}
      />
    );
  }

  if (query.error) {
    return <ErrorState error={query.error} onRetry={() => { void query.refetch(); }} />;
  }

  if (!item) {
    return (
      <EmptyState
        title={t('common.notFoundTitle')}
        action={<Link to="/worker/work" className="text-primary underline">{t('common.back')}</Link>}
      />
    );
  }

  const statusText: Record<string, string> = {
    DRAFT: t('wWorkDetails.status.draft'),
    PENDING_VERIFICATION: t('wWorkDetails.status.pending'),
    VERIFIED: t('wWorkDetails.status.verified'),
    CHANGES_REQUESTED: t('wWorkDetails.status.changes'),
    REJECTED: t('wWorkDetails.status.rejected'),
    CANCELLED: t('wWorkDetails.status.cancelled'),
  };

  const canCancel = !assistantOnly && ['DRAFT', 'PENDING_VERIFICATION'].includes(item.status);

  return (
    <div className="mx-auto max-w-3xl lg:max-w-4xl space-y-4">
      <PageHeader
        title={item.entryNo}
        actions={<StatusBadge kind="verification" status={item.status} />}
        backTo="/worker/work"
      />

      <Section>
        <div className={`rounded-md p-3 text-sm ${
          item.status === 'CHANGES_REQUESTED'
            ? 'bg-info-soft text-info'
            : item.status === 'REJECTED'
              ? 'bg-bad-soft text-bad'
              : item.status === 'VERIFIED'
                ? 'bg-ok-soft text-ok'
                : 'bg-neutral-soft text-ink'
        }`}>
          {statusText[item.status]}
          {(item.status === 'CHANGES_REQUESTED' || item.status === 'REJECTED') && item.reviewReason && (
            <strong className="mt-1 block">{item.reviewReason}</strong>
          )}
        </div>
      </Section>

      <Section title={t('wWorkDetails.details')}>
        <KeyValueList
          columns={2}
          items={[
            { label: t('wWorkDetails.fields.site'), value: item.site.name },
            { label: t('wWorkDetails.fields.client'), value: item.site.clientName },
            { label: t('wWorkDetails.fields.date'), value: formatDate(item.workDate) },
            { label: t('wWorkDetails.fields.time'), value: formatTime(item.workTime) },
            { label: t('wWorkDetails.fields.surveyor'), value: item.surveyor.name },
            { label: t('wWorkDetails.fields.assistant'), value: item.assistant?.name ?? '—' },
            { label: t('wWorkDetails.fields.remarks'), value: item.remarks },
            { label: t('wWorkDetails.fields.submitted'), value: item.submittedAt ? formatDateTime(item.submittedAt) : '—' },
          ]}
        />
      </Section>

      {assistantOnly ? (
        <Section>
          <p className="text-sm text-muted">{t('wWorkDetails.assistantOnly')}</p>
        </Section>
      ) : item.expense ? (
        <Section title={t('wWorkDetails.expense')}>
          <KeyValueList
            items={[
              { label: t('wWorkDetails.fields.amount'), value: <Money paise={item.expense.amountPaise} strong /> },
              { label: t('wWorkDetails.fields.category'), value: categoryText(item.expense, t) },
              { label: t('wWorkDetails.fields.expenseStatus'), value: <StatusBadge kind="verification" status={item.expense.status} /> },
            ]}
          />
        </Section>
      ) : null}

      {!assistantOnly && (
        <Section title={t('wWorkDetails.actions')}>
          <div className="flex flex-col gap-2">
            {item.status === 'DRAFT' && (
              <>
                <Button fullWidth onClick={() => mutation.mutate('submit')} loading={mutation.isPending}>
                  {t('wWorkDetails.submit')}
                </Button>
                <Button fullWidth variant="secondary" onClick={() => navigate(`/worker/work/${id}/edit`)}>
                  {t('wWorkDetails.edit')}
                </Button>
              </>
            )}
            {item.status === 'CHANGES_REQUESTED' && (
              <Button fullWidth onClick={() => navigate(`/worker/work/${id}/edit`)}>
                {t('wWorkDetails.editResubmit')}
              </Button>
            )}
            {item.status === 'REJECTED' && (
              <Button fullWidth onClick={() => navigate('/worker/add')}>
                {t('wWorkDetails.createNew')}
              </Button>
            )}
            {canCancel && (
              <Button fullWidth variant="danger" onClick={() => setCancelOpen(true)}>
                {t('wWorkDetails.cancelEntry')}
              </Button>
            )}
          </div>
        </Section>
      )}

      <Section title={t('wWorkDetails.history')}>
        <ol className="space-y-4 border-l border-line pl-4">
          {item.versions.map((version) => {
            const key = `wWorkDetails.action.${version.action}`;
            return (
              <li key={`${version.version}-${version.createdAt}`} className="relative">
                <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-primary" />
                <p className="text-sm font-semibold">
                  {t(key) === key ? version.action : t(key)} · v{version.version}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {version.actorName ?? t('wWorkDetails.system')} · {formatDateTime(version.createdAt)}
                </p>
                {version.reason && <p className="mt-1 text-sm">{version.reason}</p>}
              </li>
            );
          })}
        </ol>
      </Section>

      <ConfirmDialog
        open={cancelOpen}
        title={t('wWorkDetails.cancelTitle')}
        message={t('wWorkDetails.cancelConfirm')}
        confirmLabel={t('wWorkDetails.cancelEntry')}
        danger
        loading={mutation.isPending}
        onClose={() => setCancelOpen(false)}
        onConfirm={() => mutation.mutate('cancel')}
      />
    </div>
  );
}