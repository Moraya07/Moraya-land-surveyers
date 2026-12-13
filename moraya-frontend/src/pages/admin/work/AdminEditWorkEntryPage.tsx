import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type { WorkEntryDetail } from '../../../api/types';
import { PageHeader } from '../../../components/data/PageHeader';
import { ErrorState, SkeletonBlock } from '../../../components/data/States';
import { useToast } from '../../../components/ui/Toast';
import { WorkEntryForm } from '../../../components/work/WorkEntryForm';
import { useT } from '../../../i18n';
import { useReturnTo } from '../../../lib/returnTo';

/**
 * An admin fixes a pending entry, then goes back to where they came from
 * (Approvals with the same filters, via ?returnTo=). The entry stays pending.
 */
export function AdminEditWorkEntryPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { back } = useReturnTo(`/admin/work/${id}`);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { t } = useT();

  useEffect(() => {
    document.title = `${t('wEdit.adminTitle')} | Moraya`;
  }, [t]);

  const query = useQuery({
    queryKey: ['work', 'detail', id],
    queryFn: () => api.get<WorkEntryDetail>(`/work-entries/${id}`),
    enabled: Boolean(id),
  });

  const item = query.data;
  const locked = Boolean(item && item.status !== 'PENDING_VERIFICATION');

  useEffect(() => {
    if (locked) {
      toast.info(t('wEdit.notPending'));
      navigate(back, { replace: true });
    }
  }, [locked, toast, t, navigate, back]);

  if (query.isLoading) return <SkeletonBlock h="h-40" />;
  if (query.error) {
    return <ErrorState error={query.error} onRetry={() => { void query.refetch(); }} />;
  }
  if (!item || locked) return null;

  return (
    <div className="mx-auto max-w-[640px] space-y-4">
      <PageHeader title={t('wEdit.adminTitle')} subtitle={item.entryNo} backTo={back} />

      <div className="rounded-md border border-info bg-info-soft p-3 text-sm text-ink">
        {t('wEdit.adminHint')}
      </div>

      <WorkEntryForm
        mode="edit"
        adminMode
        adminEdit
        entry={item}
        onSaved={async () => {
          await invalidate(queryClient, 'work', 'wk', 'approvals', 'expenses', 'dashboard');
          toast.success(t('wEdit.adminSaved'));
          navigate(back);
        }}
      />
    </div>
  );
}
