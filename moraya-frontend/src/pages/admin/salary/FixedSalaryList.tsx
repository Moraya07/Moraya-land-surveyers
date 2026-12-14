import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';

import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type { FixedSalaryDto, FixedSalaryResult } from '../../../api/types';
import { useT } from '../../../i18n';
import { formatEmployeeCode } from '../../../lib/employeeCode';
import { Money } from '../../../components/data/Money';
import { BulkActionBar } from '../../../components/data/BulkActionBar';
import { BulkResultDialog } from '../../../components/data/BulkResultDialog';
import { EmptyState, ErrorState, SkeletonCards } from '../../../components/data/States';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Checkbox } from '../../../components/ui/fields/Checkbox';
import { FormField } from '../../../components/ui/fields/FormField';
import { MoneyInput } from '../../../components/ui/fields/MoneyInput';
import { TextInput } from '../../../components/ui/fields/TextInput';
import { useToast } from '../../../components/ui/Toast';
import { BULK_HEAVY_BATCH_SIZE, runInChunks, type BulkResult } from '../../../lib/bulk';
import { useSelection } from '../../../lib/useSelection';

/** One row per active employee with the fixed salary and an edit button. */
export function FixedSalaryList() {
  const { t } = useT();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<FixedSalaryDto | null>(null);
  const toast = useToast();
  const queryClient = useQueryClient();
  const [selectMode, setSelectMode] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkAmount, setBulkAmount] = useState<number | null>(null);
  const [processed, setProcessed] = useState(0);
  const [failures, setFailures] = useState<BulkResult['failed']>([]);
  // Names kept from the moment of sending: the list reloads afterwards.
  const [sentNames, setSentNames] = useState(new Map<string, string>());

  // Cleared by itself when the search changes.
  const selection = useSelection({ resetKey: search.trim().toLowerCase() });

  const query = useQuery({
    queryKey: ['salary', 'fixed'],
    queryFn: () => api.get<FixedSalaryDto[]>('/salary/fixed'),
  });

  const needle = search.trim().toLowerCase();
  const rows = (query.data ?? []).filter(
    ({ employee }) =>
      !needle ||
      employee.name.toLowerCase().includes(needle) ||
      formatEmployeeCode(employee.employeeCode).toLowerCase().includes(needle),
  );

  const bulkMutation = useMutation({
    mutationFn: (input: { ids: string[]; amount: number }) =>
      // Fewer rows per request than other bulk actions: each one fills in
      // missing salary months first.
      runInChunks(
        input.ids,
        (part) =>
          api.post<BulkResult>('/salary/fixed-bulk', {
            employeeIds: part,
            monthlySalaryPaise: input.amount,
          }),
        { size: BULK_HEAVY_BATCH_SIZE, onProgress: setProcessed },
      ),
    onSuccess: async (outcome) => {
      selection.clear();
      setSelectMode(false);
      setBulkOpen(false);

      const counts = { done: outcome.done.length, failed: outcome.failed.length };

      if (counts.failed > 0) toast.error(t('salary.fixedBulkResult', counts));
      else toast.success(t('salary.fixedBulkResult', counts));

      setFailures(outcome.failed);

      await invalidate(queryClient, 'salary', 'employees', 'dashboard');
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t('errors.generic'));
    },
  });

  const allIds = rows.map((row) => row.employee.id);

  return (
    <section className={selectMode ? 'space-y-3 pb-24' : 'space-y-3'}>
      <p className="text-sm text-muted">{t('salary.fixedHint')}</p>
      <TextInput
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t('common.search')}
        aria-label={t('common.search')}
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
            {selectMode ? t('common.cancel') : t('salary.fixedSelect')}
          </Button>
        </div>
      )}

      {query.isLoading ? (
        <SkeletonCards />
      ) : query.error ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title={t('salary.noResults')} />
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
          {rows.map((row) => (
            <li key={row.employee.id} className="flex items-center gap-3 px-4 py-2">
              {selectMode && (
                <Checkbox
                  checked={selection.isSelected(row.employee.id)}
                  onChange={(checked) => selection.toggle(row.employee.id, checked)}
                  label=""
                  ariaLabel={t('bulk.selectRow')}
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-ink">{row.employee.name}</div>
                <div className="truncate text-xs text-muted">
                  {formatEmployeeCode(row.employee.employeeCode)} · {row.employee.designation}
                </div>
              </div>
              <div className="text-right text-sm tabular text-ink">
                {row.monthlySalaryPaise > 0 ? (
                  <Money paise={row.monthlySalaryPaise} />
                ) : (
                  <span className="text-muted">{t('salary.notSet')}</span>
                )}
              </div>
              {!selectMode && (
              <button
                type="button"
                onClick={() => setEditing(row)}
                aria-label={`${t('salary.editFixed')}: ${row.employee.name}`}
                className="touch inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-neutral-soft hover:text-ink"
              >
                <Pencil size={17} aria-hidden="true" />
              </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {selectMode && allIds.length > 0 && (
        <BulkActionBar
          count={selection.count}
          onClear={selection.clear}
          onSelectAll={() => selection.selectAll(allIds)}
          allSelected={selection.headerState(allIds) === 'all'}
        >
          <Button
            disabled={selection.count === 0 || bulkMutation.isPending}
            onClick={() => {
              setBulkAmount(null);
              setBulkOpen(true);
            }}
          >
            {t('salary.fixedBulkSet')}
          </Button>
        </BulkActionBar>
      )}

      <FixedSalaryBulkDialog
        open={bulkOpen}
        count={selection.count}
        amount={bulkAmount}
        onAmount={setBulkAmount}
        loading={bulkMutation.isPending}
        processed={processed}
        error={bulkMutation.error instanceof Error ? bulkMutation.error.message : undefined}
        onClose={() => {
          if (!bulkMutation.isPending) setBulkOpen(false);
        }}
        onSubmit={() => {
          if (!bulkAmount) return;

          setSentNames(
            new Map(
              rows
                .filter((row) => selection.isSelected(row.employee.id))
                .map((row) => [
                  row.employee.id,
                  `${row.employee.name} · ${formatEmployeeCode(row.employee.employeeCode)}`,
                ]),
            ),
          );
          bulkMutation.mutate({ ids: selection.selectedIds, amount: bulkAmount });
        }}
      />

      <BulkResultDialog
        failures={failures}
        title={t('salary.fixedBulkFailed')}
        getLabel={(id) => sentNames.get(id) ?? id}
        onClose={() => setFailures([])}
      />

      {editing && <FixedSalaryDialog row={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

function FixedSalaryDialog({ row, onClose }: { row: FixedSalaryDto; onClose: () => void }) {
  const { t } = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState<number | null>(row.monthlySalaryPaise || null);

  const mutation = useMutation({
    mutationFn: () =>
      api.put<FixedSalaryResult>(`/salary/fixed/${row.employee.id}`, {
        monthlySalaryPaise: amount ?? 0,
      }),
    onSuccess: async (result) => {
      await invalidate(queryClient, 'salary');
      toast.success(t(result.thisMonth === 'kept' ? 'salary.fixedSavedKept' : 'salary.fixedSaved'));
      onClose();
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mutation.isPending) mutation.mutate();
  }

  return (
    <Dialog open onClose={onClose} title={t('salary.editFixed')}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm font-medium text-ink">
          {row.employee.name} · {formatEmployeeCode(row.employee.employeeCode)}
        </p>
        <FormField label={t('salary.fixedAmount')} htmlFor="fixed-salary">
          <MoneyInput id="fixed-salary" value={amount} onChange={setAmount} />
        </FormField>
        <p className="text-sm text-muted">{t('salary.fixedRule')}</p>

        {mutation.error && <p role="alert" className="text-sm text-bad">{mutation.error.message}</p>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={mutation.isPending}>{t('common.save')}</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** One amount for every selected employee. It must be more than zero. */
function FixedSalaryBulkDialog({
  open,
  count,
  amount,
  onAmount,
  loading,
  processed,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  count: number;
  amount: number | null;
  onAmount: (value: number | null) => void;
  loading: boolean;
  processed: number;
  error?: string;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const { t } = useT();

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('salary.fixedBulkTitle')}
      size="sm"
      footer={
        <>
          <Button type="button" variant="secondary" disabled={loading} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            disabled={!amount || amount <= 0 || count === 0 || loading}
            loading={loading}
            onClick={onSubmit}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm font-medium text-ink">
          {t('salary.fixedBulkCount', { n: count })}
        </p>
        <FormField label={t('salary.fixedAmount')} htmlFor="fixed-salary-bulk">
          <MoneyInput id="fixed-salary-bulk" value={amount} onChange={onAmount} />
        </FormField>
        <p className="text-sm text-muted">{t('salary.fixedBulkRule')}</p>

        {loading && (
          <p className="text-sm text-muted" role="status">
            {t('salary.markPaidProgress', { done: processed, total: count })}
          </p>
        )}
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      </div>
    </Dialog>
  );
}
