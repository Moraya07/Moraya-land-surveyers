import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type { AdvanceDto, ListMeta } from '../../../api/types';
import { useT } from '../../../i18n';
import { DateText } from '../../../components/data/DateText';
import { Money } from '../../../components/data/Money';
import { Pagination } from '../../../components/data/Pagination';
import { ResponsiveList } from '../../../components/data/ResponsiveList';
import { SummaryStrip } from '../../../components/data/SummaryStrip';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { formatEmployeeCode } from '../../../lib/employeeCode';

const PAGE_SIZE = 25;

type AdvanceMeta = Omit<ListMeta, 'totals'> & { totals?: { amountPaise?: number } };

interface AdvanceListProps {
  filters: { employeeId: string; fromMonth: string; toMonth: string; q: string };
  page: number;
  onPageChange: (page: number) => void;
  onEdit: (advance: AdvanceDto) => void;
}

export function AdvanceList({ filters, page, onPageChange, onEdit }: AdvanceListProps) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const [removing, setRemoving] = useState<AdvanceDto | null>(null);

  const result = useQuery({
    queryKey: ['salary', 'advances', filters, page],
    queryFn: () => api.getList<AdvanceDto>('/advances', { ...filters, page, pageSize: PAGE_SIZE }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete<{ id: string }>(`/advances/${id}`),
    onSuccess: async () => {
      await invalidate(queryClient, 'salary');
      setRemoving(null);
    },
  });

  const rows = result.data?.data ?? [];
  const meta = result.data?.meta as AdvanceMeta | undefined;

  const actions = (row: AdvanceDto) => (
    <div className="flex justify-end gap-2">
      <Button type="button" variant="secondary" onClick={() => onEdit(row)}>{t('common.edit')}</Button>
      <Button type="button" variant="danger" onClick={() => { remove.reset(); setRemoving(row); }}>
        {t('advance.delete')}
      </Button>
    </div>
  );

  return (
    <div className="space-y-4">
      <SummaryStrip
        items={[{ label: t('advance.total'), value: <Money paise={meta?.totals?.amountPaise ?? 0} /> }]}
      />

      <ResponsiveList
        rows={rows}
        getKey={(row) => row.id}
        loading={result.isLoading}
        error={result.error}
        onRetry={() => void result.refetch()}
        empty={{ title: t('advance.empty') }}
        columns={[
          {
            key: 'employee',
            header: t('salary.employee'),
            render: (row: AdvanceDto) => (
              <div>
                {row.employee.name}
                <div className="text-xs text-muted">{formatEmployeeCode(row.employee.employeeCode)}</div>
              </div>
            ),
          },
          { key: 'date', header: t('advance.date'), render: (row: AdvanceDto) => <DateText value={row.date} /> },
          { key: 'amount', header: t('common.amount'), align: 'right', render: (row: AdvanceDto) => <Money paise={row.amountPaise} /> },
          { key: 'note', header: t('advance.note'), wrap: true, render: (row: AdvanceDto) => row.note ?? '—' },
          { key: 'actions', header: t('common.actions'), align: 'right', minWidth: 190, render: actions },
        ]}
        renderCard={(row) => (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <strong>{row.employee.name}</strong>
              <Money paise={row.amountPaise} strong />
            </div>
            <div className="text-xs text-muted">
              {formatEmployeeCode(row.employee.employeeCode)} · <DateText value={row.date} />
            </div>
            {row.note && <p className="whitespace-pre-wrap text-sm">{row.note}</p>}
            {actions(row)}
          </div>
        )}
      />

      <Pagination page={page} pageSize={PAGE_SIZE} total={meta?.total ?? 0} onChange={onPageChange} />

      <ConfirmDialog
        open={removing !== null}
        title={t('advance.deleteTitle')}
        message={
          remove.error
            ? remove.error.message
            : t('advance.deleteMessage', { name: removing?.employee.name ?? '' })
        }
        confirmLabel={t('advance.delete')}
        danger
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
