import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../api/client';
import { friendlyError } from '../../../api/errors';
import { invalidate } from '../../../api/invalidate';
import type { Permission, UserDetail } from '../../../api/types';
import { useAuth } from '../../../api/session';
import { useT } from '../../../i18n';
import { formatDate } from '../../../lib/format';
import { Avatar } from '../../../components/data/Avatar';
import { PageHeader } from '../../../components/data/PageHeader';
import { KeyValueList } from '../../../components/data/KeyValueList';
import { Section } from '../../../components/data/Section';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { ErrorState, SkeletonBlock } from '../../../components/data/States';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Checkbox } from '../../../components/ui/fields/Checkbox';
import { Textarea } from '../../../components/ui/fields/Textarea';
import { ReasonDialog } from '../../../components/ui/ReasonDialog';
import { useToast } from '../../../components/ui/Toast';
import { formatEmployeeCode } from '../../../lib/employeeCode';

interface PermissionCatalogItem { key: Permission; label: string; description: string }

export function UserDetailsPage() {
  const { t } = useT();
  const { user: viewer, can } = useAuth();
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [selectedPermissions, setSelectedPermissions] = useState<Permission[]>([]);
  const [promoteReason, setPromoteReason] = useState('');
  const [promoteError, setPromoteError] = useState('');
  const [revokeOpen, setRevokeOpen] = useState(false);

  const userQuery = useQuery({ queryKey: ['users', 'detail', id], queryFn: () => api.get<UserDetail>(`/users/${id}`), enabled: Boolean(id) });
  const catalogQuery = useQuery({ queryKey: ['users', 'catalog'], queryFn: () => api.get<PermissionCatalogItem[]>('/permissions/catalog'), staleTime: 5 * 60 * 1000, enabled: promoteOpen });
  const target = userQuery.data;
  const isSelf = Boolean(target && viewer?.employeeId === target.id);

  const refresh = async () => {
    await invalidate(queryClient, 'users', 'employees', 'lookup');
    await userQuery.refetch();
  };

  const promoteMutation = useMutation({
    mutationFn: () => api.post<UserDetail>(`/users/${id}/promote`, { permissions: selectedPermissions, ...(promoteReason.trim() ? { reason: promoteReason.trim() } : {}) }),
    onSuccess: async () => {
      setPromoteOpen(false); setPromoteReason(''); setPromoteError('');
      toast.success(t('userDetails.promote.success'));
      await refresh();
    },
    onError: (error) => setPromoteError(friendlyError(error, t)),
  });

  const revokeMutation = useMutation({
    mutationFn: (reason: string) => api.post<UserDetail>(`/users/${id}/revoke-sub-admin`, { reason }),
    onSuccess: async () => {
      setRevokeOpen(false); toast.success(t('userDetails.remove.success'));
      await refresh();
    },
  });

  function openPromote() {
    setSelectedPermissions([]);
    setPromoteReason('');
    setPromoteError('');
    setPromoteOpen(true);
  }

  function togglePermission(permission: Permission, checked: boolean) {
    setSelectedPermissions((current) => checked ? [...current, permission] : current.filter((item) => item !== permission));
  }

  if (userQuery.isLoading) return <div className="space-y-4"><SkeletonBlock h="h-16" /><SkeletonBlock h="h-40" /><SkeletonBlock h="h-48" /></div>;
  if (userQuery.error || !target) return <ErrorState error={userQuery.error ?? new Error(t('userDetails.notFound'))} onRetry={() => void userQuery.refetch()} />;

  const canPromote = target.role === 'WORKER' && target.status === 'ACTIVE' && !isSelf;
  const canManageSubAdmin = target.role === 'SUB_ADMIN' && !isSelf;

  return (
    <div className="space-y-5">
      <PageHeader title={target.name} backTo="/admin/users" actions={
        <>
          {canPromote && <Button onClick={openPromote}>{t('userDetails.promote.action')}</Button>}
          {canManageSubAdmin && <Button variant="secondary" onClick={() => navigate(`/admin/users/${id}/permissions`)}>{t('userDetails.editPermissions')}</Button>}
          {canManageSubAdmin && <Button variant="danger" onClick={() => setRevokeOpen(true)}>{t('userDetails.remove.action')}</Button>}
        </>
      } />
      <Section>
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={target.name} employeeId={target.id} photoVersion={target.photoUpdatedAt} size={56} />
          <div className="min-w-0 flex-1"><h2 className="text-base font-semibold text-ink">{target.name}</h2><p className="text-sm text-muted">{formatEmployeeCode(target.employeeCode)}</p><div className="mt-2 flex flex-wrap gap-2"><StatusBadge kind="role" status={target.role} /><StatusBadge kind="employee" status={target.status} /></div></div>
        </div>
        <div className="mt-5"><KeyValueList items={[
          { label: t('userDetails.fields.email'), value: target.email },
          { label: t('userDetails.fields.designation'), value: target.designation || '—' },
          { label: t('common.status'), value: <StatusBadge kind="employee" status={target.status} /> },
        ]} /></div>
        {can('employee_management') && <div className="mt-4 border-t border-line pt-3"><Link className="text-sm font-medium text-primary underline-offset-4 hover:underline" to={`/admin/employees/${target.id}`}>{t('userDetails.viewEmployee')}</Link></div>}
      </Section>
      <Section title={t('userDetails.access.title')}>
        {target.role === 'MAIN_ADMIN' ? <p className="text-sm text-muted">{t('userDetails.fullAccess')}</p> : target.role === 'WORKER' ? <p className="text-sm text-muted">{t('userDetails.noAccess')}</p> : (
          <ul className="divide-y divide-line">
            {target.permissions.map((item) => <li key={item.permission} className="py-3 first:pt-0 last:pb-0"><div className="font-medium text-ink">{t(`permission.${item.permission}.label`)}</div><p className="mt-1 text-sm text-muted">{t(`permission.${item.permission}.desc`)}</p><p className="mt-1 text-xs text-muted">{t('userDetails.grantedBy', { date: formatDate(item.grantedAt.slice(0, 10)), name: item.grantedBy?.name ?? t('userDetails.unknown') })}</p></li>)}
          </ul>
        )}
      </Section>
      {isSelf && <p className="text-xs text-muted">{t('userDetails.selfNotice')}</p>}
      <Dialog open={promoteOpen} onClose={() => setPromoteOpen(false)} title={t('userDetails.promote.title')} size="md" footer={<><Button variant="secondary" onClick={() => setPromoteOpen(false)}>{t('common.cancel')}</Button><Button disabled={selectedPermissions.length === 0 || catalogQuery.isLoading} loading={promoteMutation.isPending} onClick={() => { setPromoteError(''); promoteMutation.mutate(); }}>{t('userDetails.promote.confirm')}</Button></>}>
        <div className="space-y-4">
          <p className="text-sm text-muted">{t('userDetails.promote.description')}</p>
          {catalogQuery.isLoading ? <SkeletonBlock h="h-32" /> : catalogQuery.error ? <ErrorState error={catalogQuery.error} onRetry={() => void catalogQuery.refetch()} /> : <div className="space-y-3">{(catalogQuery.data ?? []).map((item) => { const labelKey = `permission.${item.key}.label`; const descriptionKey = `permission.${item.key}.desc`; const translatedLabel = t(labelKey); const translatedDescription = t(descriptionKey); return <div key={item.key} className="rounded-md border border-line p-3"><Checkbox checked={selectedPermissions.includes(item.key)} onChange={(checked) => togglePermission(item.key, checked)} label={translatedLabel === labelKey ? item.label : translatedLabel} className="font-semibold" /><p className="ml-8 mt-1 text-xs text-muted">{translatedDescription === descriptionKey ? item.description : translatedDescription}</p></div>; })}</div>}
          <div><label htmlFor="promote-reason" className="mb-1 block text-sm font-medium">{t('userDetails.promote.reasonOptional')}</label><Textarea id="promote-reason" value={promoteReason} onChange={(event) => setPromoteReason(event.currentTarget.value)} maxLength={300} rows={3} showCount /></div>
          {selectedPermissions.length === 0 && <p className="text-xs text-bad">{t('userDetails.promote.selectOne')}</p>}
          {promoteError && <p role="alert" className="text-sm text-bad">{promoteError}</p>}
        </div>
      </Dialog>
      <ReasonDialog open={revokeOpen} onClose={() => setRevokeOpen(false)} title={t('userDetails.remove.title')} message={t('userDetails.remove.message')} label={t('userDetails.remove.reason')} minLength={5} maxLength={300} confirmLabel={t('userDetails.remove.confirm')} danger loading={revokeMutation.isPending} error={revokeMutation.error ? friendlyError(revokeMutation.error, t) : undefined} onSubmit={(reason) => revokeMutation.mutate(reason)} />
    </div>
  );
}