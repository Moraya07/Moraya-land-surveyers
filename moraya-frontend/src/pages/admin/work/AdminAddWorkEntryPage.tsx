import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '../../../components/data/PageHeader';
import { WorkEntryForm } from '../../../components/work/WorkEntryForm';
import type { WorkEntryDetail } from '../../../api/types';
import { useAuth } from '../../../api/session';
import { useToast } from '../../../components/ui/Toast';
import { useT } from '../../../i18n';
import { invalidate } from '../../../api/invalidate';

/**
 * Main admin and sub admin add a work entry the same way a worker does,
 * and choose who it is for (themselves or any employee).
 * It is sent for approval like any other entry.
 */
export function AdminAddWorkEntryPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const { can } = useAuth();
  const { t } = useT();

  useEffect(() => {
    document.title = `${t('wAdd.title')} | Moraya`;
  }, [t]);

  const presetSiteId = params.get('siteId') ?? undefined;
  const canView = can('work_expense_view', 'verification');

  async function saved(entry: WorkEntryDetail) {
    toast.success(t('wAdd.submitted'));
    await invalidate(qc, 'work', 'wk', 'dashboard', 'approvals', 'expenses');
    // A sub admin without the "view work" permission cannot open the details page.
    navigate(canView ? `/admin/work/${entry.id}` : '/admin');
  }

  return (
    <div className="mx-auto max-w-[640px] space-y-4">
      <PageHeader
        title={t('wAdd.title')}
        backTo={canView ? '/admin/work' : '/admin'}
      />
      <WorkEntryForm
        mode="create"
        adminMode
        presetSiteId={presetSiteId}
        onSaved={saved}
      />
    </div>
  );
}
