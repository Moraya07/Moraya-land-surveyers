import { useSearchParams, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '../../components/data/PageHeader';
import { WorkEntryForm } from '../../components/work/WorkEntryForm';
import type { WorkEntryDetail } from '../../api/types';
import { useToast } from '../../components/ui/Toast';
import { useT } from '../../i18n';
import { invalidate } from '../../api/invalidate';

export function AddWorkEntryPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const { t } = useT();

  useEffect(() => {
    document.title = `${t('wAdd.title')} | Moraya`;
  }, [t]);

  const presetSiteId = params.get('siteId') ?? undefined;

  async function saved(
    entry: WorkEntryDetail,
    action: 'submitted' | 'draft' | 'updated',
  ) {
    toast.success(action === 'draft' ? t('wAdd.draftSaved') : t('wAdd.submitted'));
    await invalidate(qc, 'wk', 'dashboard', 'approvals');
    navigate(`/worker/work/${entry.id}`);
  }

  return (
    <div className="mx-auto max-w-[640px] space-y-4">
      <PageHeader title={t('wAdd.title')} backTo="/worker" />
      <WorkEntryForm mode="create" presetSiteId={presetSiteId} onSaved={saved} />
    </div>
  );
}