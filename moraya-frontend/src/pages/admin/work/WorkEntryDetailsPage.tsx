import { categoryText } from '../../../lib/categories';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useReturnTo, withReturnTo } from '../../../lib/returnTo';

import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type { WorkEntryDetail } from '../../../api/types';
import { useAuth } from '../../../api/session';
import { DateText } from '../../../components/data/DateText';
import { KeyValueList } from '../../../components/data/KeyValueList';
import { Money } from '../../../components/data/Money';
import { PageHeader } from '../../../components/data/PageHeader';
import { Section } from '../../../components/data/Section';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { ReasonDialog } from '../../../components/ui/ReasonDialog';
import { useT } from '../../../i18n';
import { formatDateTime } from '../../../lib/format';
import { useToast } from '../../../components/ui/Toast';
import { formatEmployeeCode } from '../../../lib/employeeCode';

type ReviewAction = 'request-changes' | 'reject' | 'cancel';
type DialogAction = 'approve' | ReviewAction | null;

export function WorkEntryDetailsPage() {
  const { id = '' } = useParams();
  const { back, returnTo } = useReturnTo('/admin/work');
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useT();
  const { can } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [dialogAction, setDialogAction] = useState<DialogAction>(null);
  const [dialogError, setDialogError] = useState('');

  const detailQuery = useQuery({
    queryKey: ['work', 'detail', id],
    queryFn: () => api.get<WorkEntryDetail>(`/work-entries/${id}`),
    enabled: Boolean(id),
  });

  const detail = detailQuery.data;
  const hasVerification = can('verification');
  const isPending = detail?.status === 'PENDING_VERIFICATION';
  const canCancel =
    detail?.status === 'PENDING_VERIFICATION' ||
    detail?.status === 'VERIFIED';

  const actionMutation = useMutation({
    mutationFn: async ({
      action,
      reason,
    }: {
      action: DialogAction;
      reason?: string;
    }) => {
      if (!action) return;

      const path = `/work-entries/${id}/${action}`;

      if (action === 'approve') {
        return api.post<WorkEntryDetail>(path, {});
      }

      return api.post<WorkEntryDetail>(path, { reason });
    },
    onSuccess: async () => {
      await invalidate(queryClient, 'work', 'approvals', 'expenses', 'dashboard');
      setDialogAction(null);
      setDialogError('');
      toast.success(t('workDetails.actionSuccess'));
    },
    onError: (error) => {
      const message =
        error instanceof Error ? error.message : t('errors.generic');
      setDialogError(message);
    },
  });

  function openAction(action: DialogAction) {
    setDialogError('');
    setDialogAction(action);
  }

  function confirmApprove() {
    actionMutation.mutate({ action: 'approve' });
  }

  function submitReason(reason: string) {
    if (dialogAction === 'approve' || !dialogAction) return;
    actionMutation.mutate({ action: dialogAction, reason });
  }

  if (detailQuery.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 animate-pulse rounded bg-neutral-soft" />
        <div className="h-52 animate-pulse rounded-lg bg-neutral-soft" />
      </div>
    );
  }

  if (detailQuery.isError || !detail) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-bad/30 bg-bad-soft p-4 text-sm text-bad"
      >
        {t('workDetails.loadError')}
      </div>
    );
  }

  const showReasonBanner = Boolean(
    detail.reviewReason &&
    ['CHANGES_REQUESTED', 'REJECTED', 'CANCELLED'].includes(detail.status),
  );

  const history = [...detail.versions].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );

  const actionLabel = (action: string) => {
    const key = `workDetails.action.${action}`;
    const translated = t(key);
    return translated === key ? action : translated;
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={detail.entryNo}
        backTo={back}
        actions={
          hasVerification && (isPending || canCancel) ? (
            <div className="flex flex-wrap gap-2">
              {isPending && (
                <>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      navigate(
                        withReturnTo(
                          `/admin/work/${id}/edit`,
                          // Come back to this page, which keeps its own Back target.
                          withReturnTo(location.pathname, returnTo),
                        ),
                      )
                    }
                  >
                    {t('workDetails.actions.edit')}
                  </Button>
                  <Button
                    onClick={() => openAction('approve')}
                  >
                    {t('workDetails.actions.approve')}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => openAction('request-changes')}
                  >
                    {t('workDetails.actions.requestChanges')}
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => openAction('reject')}
                  >
                    {t('workDetails.actions.reject')}
                  </Button>
                </>
              )}
              {canCancel && (
                <Button
                  variant="danger"
                  onClick={() => openAction('cancel')}
                >
                  {t('workDetails.actions.cancel')}
                </Button>
              )}
            </div>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge kind="verification" status={detail.status} />
        <span className="text-xs text-muted">
          {t('workDetails.version')} {detail.version}
        </span>
        {detail.editedBy && (
          <span className="inline-flex rounded-full bg-info-soft px-2.5 py-1 text-xs font-medium text-info">
            {t('workDetails.editedBy')}
          </span>
        )}
      </div>

      {showReasonBanner && (
        <div
          role="status"
          className="rounded-lg border border-info/30 bg-info-soft p-4"
        >
          <p className="text-sm font-semibold text-info">
            {t(`workDetails.banner.${detail.status}`)}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-ink">
            {detail.reviewReason}
          </p>
        </div>
      )}

      <Section title={t('workDetails.details')}>
        <KeyValueList
          items={[
            {
              label: t('workDetails.fields.site'),
              value: (
                <Link className="text-primary" to={`/admin/sites/${detail.site.id}`}>
                  {detail.site.name}
                </Link>
              ),
            },
            {
              label: t('workDetails.fields.client'),
              value: detail.site.clientName,
            },
            {
              label: t('workDetails.fields.date'),
              value: <DateText value={detail.workDate} />,
            },
            {
              label: t('workDetails.fields.time'),
              value: detail.workTime,
            },
            {
              label: t('workDetails.fields.surveyor'),
              value: (
                <span>
                  {detail.surveyor.name}{' '}
                  <span className="text-muted">
                    ({formatEmployeeCode(detail.surveyor.employeeCode)})
                  </span>
                </span>
              ),
            },
            {
              label: t('workDetails.fields.assistant'),
              value: detail.assistant
                ? `${detail.assistant.name} (${formatEmployeeCode(detail.assistant.employeeCode)})`
                : null,
            },
            {
              label: t('workDetails.fields.remarks'),
              value: detail.remarks,
            },
            {
              label: t('workDetails.fields.submittedAt'),
              value: detail.submittedAt
                ? formatDateTime(detail.submittedAt)
                : null,
            },
            {
              label: t('workDetails.fields.verifiedBy'),
              value: detail.verifiedBy?.name,
            },
            {
              label: t('workDetails.fields.verifiedAt'),
              value: detail.verifiedAt
                ? formatDateTime(detail.verifiedAt)
                : null,
            },
            {
              label: t('workDetails.fields.editedBy'),
              value: detail.editedBy
                ? `${detail.editedBy.name}${detail.editedAt ? ` · ${formatDateTime(detail.editedAt)}` : ''}`
                : null,
            },
            {
              label: t('workDetails.fields.version'),
              value: detail.version,
            },
          ]}
        />
      </Section>

      {detail.expense && (
        <Section title={t('workDetails.expense')}>
          <KeyValueList
            items={[
              {
                label: t('workDetails.fields.amount'),
                value: <Money paise={detail.expense.amountPaise} strong />,
              },
              {
                label: t('workDetails.fields.category'),
                value: categoryText(detail.expense, t),
              },
              {
                label: t('common.status'),
                value: (
                  <StatusBadge
                    kind="verification"
                    status={detail.expense.status}
                  />
                ),
              },
              {
                label: t('workDetails.fields.expenseNo'),
                value: (
                  <Link
                    className="text-primary"
                    to={`/admin/expenses/${detail.expense.id}`}
                  >
                    {detail.expense.expenseNo}
                  </Link>
                ),
              },
            ]}
          />
        </Section>
      )}

      <Section title={t('workDetails.history')}>
        {history.length === 0 ? (
          <p className="text-sm text-muted">{t('workDetails.emptyHistory')}</p>
        ) : (
          <ol className="space-y-4">
            {history.map((version) => (
              <li
                key={`${version.version}-${version.createdAt}`}
                className="relative border-l-2 border-line pb-1 pl-4 last:border-transparent"
              >
                <span className="absolute -left-[5px] top-1 h-2 w-2 rounded-full bg-primary" />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">
                    {t('workDetails.version')} {version.version} ·{' '}
                    {actionLabel(version.action)}
                  </p>
                  <time className="text-xs text-muted">
                    {formatDateTime(version.createdAt)}
                  </time>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {version.actorName ?? t('workDetails.system')}
                </p>
                {version.reason && (
                  <p className="mt-1 whitespace-pre-wrap text-sm text-ink">
                    {version.reason}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </Section>

      <ConfirmDialog
        open={dialogAction === 'approve'}
        onClose={() => setDialogAction(null)}
        title={t('workDetails.dialogs.approveTitle')}
        message={`${t('workDetails.dialogs.approveMessage')}${dialogError ? `\n\n${dialogError}` : ''}`}
        confirmLabel={t('workDetails.actions.approve')}
        loading={actionMutation.isPending}
        onConfirm={confirmApprove}
      />

      <ReasonDialog
        open={dialogAction === 'request-changes'}
        onClose={() => {
          setDialogAction(null);
          setDialogError('');
        }}
        title={t('workDetails.dialogs.requestChangesTitle')}
        message={t('workDetails.dialogs.requestChangesMessage')}
        label={t('workDetails.dialogs.reason')}
        minLength={5}
        maxLength={500}
        confirmLabel={t('workDetails.actions.requestChanges')}
        loading={actionMutation.isPending}
        error={dialogError}
        onSubmit={submitReason}
      />

      <ReasonDialog
        open={dialogAction === 'reject'}
        onClose={() => {
          setDialogAction(null);
          setDialogError('');
        }}
        title={t('workDetails.dialogs.rejectTitle')}
        message={t('workDetails.dialogs.rejectMessage')}
        label={t('workDetails.dialogs.reason')}
        minLength={5}
        maxLength={500}
        confirmLabel={t('workDetails.actions.reject')}
        danger
        loading={actionMutation.isPending}
        error={dialogError}
        onSubmit={submitReason}
      />

      <ReasonDialog
        open={dialogAction === 'cancel'}
        onClose={() => {
          setDialogAction(null);
          setDialogError('');
        }}
        title={t('workDetails.dialogs.cancelTitle')}
        message={t('workDetails.dialogs.cancelMessage')}
        label={t('workDetails.dialogs.reason')}
        minLength={5}
        maxLength={500}
        confirmLabel={t('workDetails.actions.cancel')}
        danger
        loading={actionMutation.isPending}
        error={dialogError}
        onSubmit={submitReason}
      />
    </div>
  );
}