import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import type { WorkEntryDetail } from '../../api/types';
import { useAuth } from '../../api/session';
import { useT } from '../../i18n';
import { useToast } from '../../components/ui/Toast';
import { PageHeader } from '../../components/data/PageHeader';
import { ErrorState, SkeletonBlock } from '../../components/data/States';
import { WorkEntryForm } from '../../components/work/WorkEntryForm';

export function EditResubmitWorkPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useT();
  const toast = useToast();

  useEffect(() => {
    document.title = `${t('wEdit.editTitle')} | Moraya`;
  }, [t]);

  const query = useQuery({
    queryKey: ['wk', 'work', 'detail', id],
    queryFn: () => api.get<WorkEntryDetail>(`/worker/work/${id}`),
    enabled: Boolean(id),
  });

  const item = query.data;
  const locked = Boolean(
    item &&
    (
      item.surveyor.id !== user?.employeeId ||
      !['DRAFT', 'CHANGES_REQUESTED'].includes(item.status)
    ),
  );

  useEffect(() => {
    if (locked) {
      toast.info(t('wEdit.locked'));
      navigate(`/worker/work/${id}`, { replace: true });
    }
  }, [locked, toast, t, navigate, id]);

  if (query.isLoading) return <SkeletonBlock h="h-40" />;
  if (query.error) return <ErrorState error={query.error} onRetry={() => { void query.refetch(); }} />;
  if (!item || locked) return null;

  const title = item.status === 'DRAFT'
    ? t('wEdit.editTitle')
    : t('wEdit.fixTitle');

  return (
    <div className="mx-auto max-w-[640px] space-y-4">
      <PageHeader title={title} subtitle={item.entryNo} backTo={`/worker/work/${id}`} />

      {item.status === 'CHANGES_REQUESTED' && item.reviewReason && (
        <div className="rounded-md border border-info bg-info-soft p-3 text-sm text-ink">
          {t('wEdit.adminAsked', { reason: item.reviewReason })}
        </div>
      )}

      <WorkEntryForm
        mode="edit"
        entry={item}
        onSaved={(saved, action) => {
          toast.success(
            action === 'submitted'
              ? t('wEdit.resubmitted')
              : t('wEdit.saved'),
          );
          navigate(`/worker/work/${saved.id}`);
        }}
      />
    </div>
  );
}