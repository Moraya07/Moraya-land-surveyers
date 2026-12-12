import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../../api/client';
import type { EmployeeStatus, ListMeta, Role, UserDto } from '../../../api/types';
import { useT } from '../../../i18n';
import { useQueryParams } from '../../../lib/useQueryParams';
import { useDebounced } from '../../../lib/useDebounced';
import { PageHeader } from '../../../components/data/PageHeader';
import { ResponsiveList } from '../../../components/data/ResponsiveList';
import { Pagination } from '../../../components/data/Pagination';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { FilterBar } from '../../../components/data/FilterBar';
import { Select } from '../../../components/ui/fields/Select';
import { SegmentedControl } from '../../../components/ui/fields/SegmentedControl';
import { Avatar } from '../../../components/data/Avatar';
import { formatEmployeeCode } from '../../../lib/employeeCode';

const DEFAULTS = { q: '', role: '', status: '', page: '1' };
const PAGE_SIZE = 25;

export function UsersPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const [params, setParams] = useQueryParams(DEFAULTS);
  const search = useDebounced(params.q, 300);

  const usersQuery = useQuery({
    queryKey: ['users', 'list', params.role, params.status, search, params.page],
    queryFn: () => api.getList<UserDto>('/users', {
      role: params.role,
      status: params.status,
      q: search,
      page: Number(params.page),
      pageSize: PAGE_SIZE,
    }),
  });

  const rows = usersQuery.data?.data ?? [];
  const meta = usersQuery.data?.meta as ListMeta | undefined;

  const columns = useMemo(() => [
    {
      key: 'name', header: t('users.name'),
      render: (user: UserDto) => <div className="flex min-w-44 items-center gap-3"><Avatar name={user.name} employeeId={user.id} photoVersion={user.photoUpdatedAt} size={34} /><div className="min-w-0"><div className="truncate font-medium">{user.name}</div><div className="text-xs text-muted">{formatEmployeeCode(user.employeeCode)}</div></div></div>,
    },
    { key: 'email', header: t('users.email'), render: (user: UserDto) => <span className="break-all">{user.email}</span> },
    { key: 'role', header: t('users.role'), render: (user: UserDto) => <StatusBadge kind="role" status={user.role} /> },
    { key: 'status', header: t('common.status'), render: (user: UserDto) => <StatusBadge kind="employee" status={user.status} /> },
    { key: 'access', header: t('users.access'), render: (user: UserDto) => user.role === 'MAIN_ADMIN' ? t('users.fullAccess') : user.role === 'SUB_ADMIN' ? t('users.permissionsCount', { n: user.permissions.length }) : '—' },
  ], [t]);

  const clearFilters = () => setParams({ q: '', role: '', status: '' });
  const hasActive = Boolean(params.q || params.role || params.status);

  return (
    <div className="space-y-5">
      <PageHeader title={t('users.title')} />
      <SegmentedControl
        value={params.role === 'SUB_ADMIN' || params.role === 'WORKER' ? params.role : params.role === '' ? 'ALL' : ''}
        onChange={(value) => setParams({ role: value === 'ALL' ? '' : value })}
        ariaLabel={t('users.quickFilter')}
        options={[
          { value: 'ALL', label: t('users.quickAll') },
          { value: 'SUB_ADMIN', label: t('users.quickSubAdmins') },
          { value: 'WORKER', label: t('users.quickWorkers') },
        ]}
        className="sm:max-w-md"
      />
      <FilterBar
        search={{ value: params.q, onChange: (q) => setParams({ q }), placeholder: t('users.searchPlaceholder') }}
        hasActive={hasActive}
        onClear={clearFilters}
      >
        <div className="w-full sm:w-48">
          <Select value={params.role} onChange={(role) => setParams({ role })} placeholder={t('users.allRoles')} options={([
            ['SUB_ADMIN', t('role.SUB_ADMIN')], ['WORKER', t('role.WORKER')], ['MAIN_ADMIN', t('role.MAIN_ADMIN')],
          ] as [Role, string][]).map(([value, label]) => ({ value, label }))} />
        </div>
        <div className="w-full sm:w-44">
          <Select value={params.status} onChange={(status) => setParams({ status })} placeholder={t('users.allStatuses')} options={(['ACTIVE', 'INACTIVE', 'REVOKED'] as EmployeeStatus[]).map((value) => ({ value, label: t(`status.${value}`) }))} />
        </div>
      </FilterBar>
      <ResponsiveList
        rows={rows}
        getKey={(user) => user.id}
        columns={columns}
        onRowClick={(user) => navigate(`/admin/users/${user.id}`)}
        renderCard={(user) => (
          <div className="space-y-3">
            <div className="flex min-w-0 items-center gap-3"><Avatar name={user.name} employeeId={user.id} photoVersion={user.photoUpdatedAt} size={40} /><div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{user.name}</div><div className="text-xs text-muted">{formatEmployeeCode(user.employeeCode)}</div></div><StatusBadge kind="employee" status={user.status} /></div>
            <div className="break-all text-sm text-muted">{user.email}</div>
            <div className="flex flex-wrap items-center justify-between gap-2"><StatusBadge kind="role" status={user.role} /><span className="text-xs text-muted">{t('users.access')}: {user.role === 'MAIN_ADMIN' ? t('users.fullAccess') : user.role === 'SUB_ADMIN' ? t('users.permissionsCount', { n: user.permissions.length }) : '—'}</span></div>
          </div>
        )}
        loading={usersQuery.isLoading}
        error={usersQuery.error}
        onRetry={() => void usersQuery.refetch()}
        empty={{ title: t('users.empty') }}
      />
      {meta && <Pagination page={meta.page} pageSize={meta.pageSize} total={meta.total} onChange={(page) => setParams({ page: String(page) })} />}
    </div>
  );
}