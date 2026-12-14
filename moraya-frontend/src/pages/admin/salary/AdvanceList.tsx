import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type { AdvanceDto, ListMeta } from '../../../api/types';
import { useT } from '../../../i18n';
import { DateText } from '../../../components/data/DateText';
import { Money } from '../../../components/data/Money';
import { BulkActionBar } from '../../../components/data/BulkActionBar';
import { BulkResultDialog } from '../../../components/data/BulkResultDialog';
import { Pagination } from '../../../components/data/Pagination';
import { ResponsiveList } from '../../../components/data/ResponsiveList';
import { SummaryStrip } from '../../../components/data/SummaryStrip';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import { runInChunks, type BulkResult } from '../../../lib/bulk';
import { formatEmployeeCode } from '../../../lib/employeeCode';
import { formatDate } from '../../../lib/format';
import { useSelection } from '../../../lib/useSelection';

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
  const toast = useToast();
  const [removing, setRemoving] = useState<AdvanceDto | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [failures, setFailures] = useState<BulkResult['failed']>([]);
  // Names kept from the moment of sending: the list reloads afterwards.
  const [sentNames, setSentNames] = useState(new Map<string, string>());

  // Cleared by itself when the page, a filter or the search changes.
  const selection = useSelection({ resetKey: JSON.stringify([filters, page]) });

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

  const bulkDelete = useMutation({
    mutationFn: (ids: string[]) =>
      // Sent in chunks of the batch size, one after another.
      runInChunks(ids, (part) => api.post<BulkResult>('/advances/bulk-delete', { ids: part })),
    onSuccess: async (outcome) => {
      selection.clear();
      setSelectMode(false);
      setBulkConfirmOpen(false);

      const counts = { done: outcome.done.length, failed: outcome.failed.length };

      if (counts.failed > 0) toast.error(t('advance.bulkResult', counts));
      else toast.success(t('advance.bulkResult', counts));

      setFailures(outcome.failed);

      // 'employees' holds the salary tab of the employee details page.
      await invalidate(queryClient, 'salary', 'employees', 'dashboard');
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t('errors.generic'));
    },
  });

  const rows = result.data?.data ?? [];
  // While the old page is still on screen its rows must not be ticked.
  const pageIds = result.isPlaceholderData ? [] : rows.map((row) => row.id);
  const selecting = selectMode;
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
    <div className={selecting ? 'space-y-4 pb-24' : 'space-y-4'}>
      <SummaryStrip
        items={[{ label: t('advance.total'), value: <Money paise={meta?.totals?.amountPaise ?? 0} /> }]}
      />

      {rows.length > 0 && (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setSelectMode((value) => !value);
              selection.clear();
            }}
          >
            {selectMode ? t('common.cancel') : t('advance.select')}
          </Button>
        </div>
      )}

      <ResponsiveList
        selectable={selecting}
        selectedKeys={selection.selectedIds}
        onToggle={(id, checked) => selection.toggle(id, checked)}
        onToggleAll={(checked) => {
          if (checked) selection.selectAll(pageIds);
          else selection.clear();
        }}
        isSelectable={() => !result.isPlaceholderData}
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
          ...(selecting
            ? []
            : [{ key: 'actions', header: t('common.actions'), align: 'right' as const, minWidth: 190, render: actions }]),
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
            {!selecting && actions(row)}
          </div>
        )}
      />

      <Pagination page={page} pageSize={PAGE_SIZE} total={meta?.total ?? 0} onChange={onPageChange} />

      {selecting && pageIds.length > 0 && (
        <BulkActionBar
          count={selection.count}
          onClear={selection.clear}
          onSelectAll={() => selection.selectAll(pageIds)}
          allSelected={selection.headerState(pageIds) === 'all'}
        >
          <Button
            variant="danger"
            disabled={selection.count === 0 || bulkDelete.isPending}
            onClick={() => setBulkConfirmOpen(true)}
          >
            {t('advance.bulkDelete')}
          </Button>
        </BulkActionBar>
      )}

      <ConfirmDialog
        open={bulkConfirmOpen}
        title={t('advance.bulkDeleteTitle')}
        message={t('advance.bulkDeleteMessage', { n: selection.count })}
        confirmLabel={t('advance.delete')}
        danger
        loading={bulkDelete.isPending}
        onConfirm={() => {
          setSentNames(
            new Map(
              rows
                .filter((row) => selection.isSelected(row.id))
                .map((row) => [row.id, `${row.employee.name} · ${formatDate(row.date)}`]),
            ),
          );
          bulkDelete.mutate(selection.selectedIds);
        }}
        onClose={() => {
          if (!bulkDelete.isPending) setBulkConfirmOpen(false);
        }}
      />

      <BulkResultDialog
        failures={failures}
        title={t('advance.bulkFailed')}
        getLabel={(id) => sentNames.get(id) ?? id}
        onClose={() => setFailures([])}
      />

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
