import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../api/client';
import { friendlyError } from '../../../api/errors';
import { invalidate } from '../../../api/invalidate';
import type { Permission, UserDetail } from '../../../api/types';
import { useT } from '../../../i18n';
import { PageHeader } from '../../../components/data/PageHeader';
import { Section } from '../../../components/data/Section';
import { SkeletonBlock } from '../../../components/data/States';
import { ErrorState } from '../../../components/data/States';
import { Checkbox } from '../../../components/ui/fields/Checkbox';
import { Textarea } from '../../../components/ui/fields/Textarea';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import { formatEmployeeCode } from '../../../lib/employeeCode';

interface PermissionCatalogItem { key: Permission; label: string; description: string }
type PermissionGroup = { key: string; permissions: Permission[] };
const GROUPS: PermissionGroup[] = [
  { key: 'people', permissions: ['employee_management'] },
  { key: 'work', permissions: ['site_management', 'work_expense_view', 'verification'] },
  { key: 'money', permissions: ['income_management', 'salary_management', 'billing_management'] },
  { key: 'reports', permissions: ['report_view', 'export', 'audit_view'] },
];
const ORDER: Permission[] = GROUPS.flatMap((group) => group.permissions);

export function PermissionEditorPage() {
  const { t } = useT();
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [selected, setSelected] = useState<Permission[]>([]);
  const [reason, setReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [redirected, setRedirected] = useState(false);

  const userQuery = useQuery({ queryKey: ['users', 'detail', id], queryFn: () => api.get<UserDetail>(`/users/${id}`), enabled: Boolean(id) });
  const catalogQuery = useQuery({ queryKey: ['users', 'catalog'], queryFn: () => api.get<PermissionCatalogItem[]>('/permissions/catalog'), staleTime: 5 * 60 * 1000 });
  const user = userQuery.data;
  const current = useMemo(() => (user?.permissions ?? []).map((item) => item.permission), [user]);

  useEffect(() => {
    if (user && user.role !== 'SUB_ADMIN' && !redirected) {
      setRedirected(true);
      toast.info(t('permissionEditor.notSubAdmin'));
      navigate(`/admin/users/${id}`, { replace: true });
    }
  }, [id, navigate, redirected, t, toast, user]);

  useEffect(() => {
    if (user?.role === 'SUB_ADMIN') setSelected(current);
  }, [current, user]);

  const added = ORDER.filter((permission) => selected.includes(permission) && !current.includes(permission));
  const removed = ORDER.filter((permission) => current.includes(permission) && !selected.includes(permission));
  const reasonValid = reason.trim().length >= 5 && reason.trim().length <= 300;
  const canSave = added.length + removed.length > 0 && selected.length > 0 && reasonValid;

  const saveMutation = useMutation({
    mutationFn: () => api.put<UserDetail>(`/users/${id}/permissions`, { permissions: ORDER.filter((permission) => selected.includes(permission)), reason: reason.trim() }),
    onSuccess: async () => {
      setConfirmOpen(false);
      toast.success(t('permissionEditor.saved'));
      await invalidate(queryClient, 'users');
      navigate(`/admin/users/${id}`, { replace: true });
    },
  });

  if (userQuery.isLoading || catalogQuery.isLoading) return <div className="space-y-4"><SkeletonBlock h="h-8" w="w-1/2" /><SkeletonBlock h="h-56" /><SkeletonBlock h="h-28" /></div>;
  if (userQuery.error) return <ErrorState error={userQuery.error} onRetry={() => void userQuery.refetch()} />;
  if (catalogQuery.error) return <ErrorState error={catalogQuery.error} onRetry={() => void catalogQuery.refetch()} />;
  if (!user || user.role !== 'SUB_ADMIN') return null;

  const catalog = catalogQuery.data ?? [];
  const catalogByKey = new Map(catalog.map((item) => [item.key, item]));
  const toggle = (permission: Permission, checked: boolean) => setSelected((items) => checked ? ORDER.filter((item) => items.includes(item) || item === permission) : items.filter((item) => item !== permission));
  const renderPermission = (permission: Permission) => {
    const item = catalogByKey.get(permission);
    const labelKey = `permission.${permission}.label`;
    const descriptionKey = `permission.${permission}.desc`;
    const translatedLabel = t(labelKey);
    const translatedDescription = t(descriptionKey);
    const label = translatedLabel === labelKey ? item?.label ?? permission : translatedLabel;
    const description = translatedDescription === descriptionKey ? item?.description ?? t('permissionEditor.catalogFallback') : translatedDescription;
    return <div key={permission} className="rounded-md border border-line p-3"><Checkbox checked={selected.includes(permission)} onChange={(checked) => toggle(permission, checked)} label={label} className="font-semibold" /><p className="ml-8 mt-1 text-xs text-muted">{description}</p></div>;
  };

  return (
    <div className="space-y-5">
      <PageHeader title={t('permissionEditor.title')} backTo={`/admin/users/${id}`} subtitle={`${user.name} · ${formatEmployeeCode(user.employeeCode)}`} />
      <Section title={t('permissionEditor.permissions')}>
        <div className="space-y-5">{GROUPS.map((group) => <div key={group.key} className="space-y-2"><h3 className="text-sm font-semibold text-ink">{t(`permissionEditor.groups.${group.key}`)}</h3><div className="grid gap-2">{group.permissions.map(renderPermission)}</div></div>)}</div>
        {selected.length === 0 && <p className="mt-3 text-sm text-bad" role="alert">{t('permissionEditor.selectAtLeastOne')}</p>}
      </Section>
      <Section title={t('permissionEditor.changeSummary')}>
        <div className="space-y-2 text-sm"><p><span className="font-medium text-ink">{t('permissionEditor.adding')}:</span> <span className="text-muted">{added.length ? added.map((permission) => t(`permission.${permission}.label`)).join(', ') : t('permissionEditor.none')}</span></p><p><span className="font-medium text-ink">{t('permissionEditor.removing')}:</span> <span className="text-muted">{removed.length ? removed.map((permission) => t(`permission.${permission}.label`)).join(', ') : t('permissionEditor.none')}</span></p></div>
      </Section>
      <Section title={t('permissionEditor.reason')}>
        <Textarea id="permission-reason" value={reason} onChange={(event) => setReason(event.currentTarget.value)} maxLength={300} rows={4} showCount placeholder={t('permissionEditor.reasonPlaceholder')} />
        <p className="mt-1 text-xs text-muted">{t('permissionEditor.reasonHint')}</p>
        {reason.trim().length > 0 && !reasonValid && <p className="mt-1 text-xs text-bad">{t('permissionEditor.reasonValidation')}</p>}
      </Section>
      {saveMutation.error && <p role="alert" className="text-sm text-bad">{friendlyError(saveMutation.error, t)}</p>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><Button variant="secondary" onClick={() => navigate(`/admin/users/${id}`)}>{t('common.cancel')}</Button><Button disabled={!canSave} onClick={() => setConfirmOpen(true)}>{t('common.save')}</Button></div>
      <ConfirmDialog open={confirmOpen} onClose={() => setConfirmOpen(false)} title={t('permissionEditor.confirm.title')} message={t('permissionEditor.confirm.message', { name: user.name })} confirmLabel={t('common.confirm')} loading={saveMutation.isPending} onConfirm={() => saveMutation.mutate()} />
    </div>
  );
}