import { categoryText } from '../../../lib/categories';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { useReturnTo } from '../../../lib/returnTo';
import { useState } from 'react';

import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type { ExpenseDetail } from '../../../api/types';
import { DateText } from '../../../components/data/DateText';
import { KeyValueList } from '../../../components/data/KeyValueList';
import { Money } from '../../../components/data/Money';
import { PageHeader } from '../../../components/data/PageHeader';
import { Section } from '../../../components/data/Section';
import { ErrorState, SkeletonBlock } from '../../../components/data/States';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { Button } from '../../../components/ui/Button';
import { ReasonDialog } from '../../../components/ui/ReasonDialog';
import { useAuth } from '../../../api/session';
import { useT } from '../../../i18n';
import { useToast } from '../../../components/ui/Toast';
import { formatEmployeeCode } from '../../../lib/employeeCode';

export function ExpenseDetailsPage() {
  const { t } = useT();
  const { id = '' } = useParams<{ id: string }>();
  const { back } = useReturnTo('/admin/expenses');
  const { can } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [voidOpen, setVoidOpen] = useState(false);

  const expenseQuery = useQuery({
    queryKey: ['expenses', 'detail', id],
    queryFn: () => api.get<ExpenseDetail>(`/expenses/${id}`),
    enabled: Boolean(id),
  });

  const expense = expenseQuery.data;

  const canVoid = Boolean(
    expense &&
      can('verification') &&
      (expense.status === 'VERIFIED' ||
        expense.status === 'PENDING_VERIFICATION'),
  );

  const voidMutation = useMutation({
    mutationFn: (reason: string) =>
      api.post<unknown>(`/expenses/${id}/void`, { reason }),
    onSuccess: async () => {
      setVoidOpen(false);
      toast.success(t('expenseDetails.voidSuccess'));

      await invalidate(
        queryClient,
        'expenses',
        'work',
        'dashboard',
      );

      await queryClient.invalidateQueries({
        queryKey: ['expenses', 'detail', id],
      });
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t('errors.generic'),
      );
    },
  });

  if (expenseQuery.isPending) {
    return (
      <div className="space-y-4">
        <SkeletonBlock h="h-8" w="w-1/2" />
        <SkeletonBlock h="h-28" />
        <SkeletonBlock h="h-44" />
      </div>
    );
  }

  if (expenseQuery.error || !expense) {
    return (
      <ErrorState
        error={
          expenseQuery.error ?? new Error(t('errors.generic'))
        }
        onRetry={() => void expenseQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={expense.expenseNo}
        backTo={back}
        actions={
          canVoid ? (
            <Button
              variant="danger"
              onClick={() => setVoidOpen(true)}
            >
              {t('expenseDetails.void')}
            </Button>
          ) : undefined
        }
      />

      <section className="rounded-lg border border-line bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-muted">
              {t('common.amount')}
            </p>
            <p className="mt-1 text-2xl font-semibold tabular text-ink">
              <Money paise={expense.amountPaise} />
            </p>
          </div>

          <StatusBadge
            kind="verification"
            status={expense.status}
          />
        </div>
      </section>

      {expense.voidReason && (
        <div
          role="status"
          className="rounded-lg border border-warn/30 bg-warn-soft p-3"
        >
          <p className="text-sm font-semibold text-warn">
            {t('expenseDetails.voidBanner')}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-ink">
            {expense.voidReason}
          </p>
        </div>
      )}

      <Section title={t('expenseDetails.details')}>
        <KeyValueList
          items={[
            {
              label: t('expenseDetails.fields.employee'),
              value: (
                <span>
                  {expense.employee.name}
                  <span className="ml-2 text-xs text-muted">
                    {formatEmployeeCode(expense.employee.employeeCode)}
                  </span>
                </span>
              ),
            },
            {
              label: t('expenseDetails.fields.site'),
              value: (
                <Link
                  className="font-medium text-primary underline-offset-2 hover:underline"
                  to={`/admin/sites/${expense.site.id}`}
                >
                  {expense.site.name}
                </Link>
              ),
            },
            {
              label: t('expenseDetails.fields.date'),
              value: <DateText value={expense.expenseDate} />,
            },
            {
              label: t('expenseDetails.fields.category'),
              value: categoryText(expense, t),
            },
            {
              label: t('expenseDetails.fields.remarks'),
              value: expense.remarks ?? '—',
            },
            {
              label: t('expenseDetails.fields.workEntry'),
              value: (
                <Link
                  className="inline-flex items-center gap-2 font-medium text-primary underline-offset-2 hover:underline"
                  to={`/admin/work/${expense.workEntry.id}`}
                >
                  {expense.workEntry.entryNo}
                  <StatusBadge
                    kind="verification"
                    status={expense.workEntry.status}
                  />
                </Link>
              ),
            },
            {
              label: t('expenseDetails.fields.verifiedAt'),
              value: (
                <DateText
                  value={expense.verifiedAt}
                  withTime
                />
              ),
            },
          ]}
        />
      </Section>

      <Section title={t('expenseDetails.history')}>
        {expense.history.length === 0 ? (
          <p className="text-sm text-muted">
            {t('expenseDetails.noHistory')}
          </p>
        ) : (
          <ol className="space-y-4">
            {expense.history.map((item) => (
              <li
                key={item.id}
                className="relative border-l-2 border-line pl-4"
              >
                <span className="absolute -left-[5px] top-1 h-2 w-2 rounded-full bg-primary" />

                <p className="text-sm font-medium text-ink">
                  {item.summary}
                </p>

                <p className="mt-1 text-xs text-muted">
                  {item.actor?.name ?? t('expenseDetails.system')} ·{' '}
                  <DateText
                    value={item.createdAt}
                    withTime
                  />
                </p>

                {item.reason && (
                  <p className="mt-2 whitespace-pre-wrap text-sm text-muted">
                    {item.reason}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </Section>

      <ReasonDialog
        open={voidOpen}
        title={t('expenseDetails.voidTitle')}
        message={t('expenseDetails.voidMessage')}
        label={t('expenseDetails.voidReason')}
        minLength={5}
        maxLength={300}
        confirmLabel={t('expenseDetails.confirmVoid')}
        danger
        loading={voidMutation.isPending}
        error={
          voidMutation.error instanceof Error
            ? voidMutation.error.message
            : undefined
        }
        onSubmit={(reason) => voidMutation.mutate(reason)}
        onClose={() => {
          if (!voidMutation.isPending) {
            setVoidOpen(false);
          }
        }}
      />
    </div>
  );
}