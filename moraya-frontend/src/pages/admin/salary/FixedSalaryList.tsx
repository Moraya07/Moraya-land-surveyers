import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';

import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type { FixedSalaryDto, FixedSalaryResult } from '../../../api/types';
import { useT } from '../../../i18n';
import { formatEmployeeCode } from '../../../lib/employeeCode';
import { Money } from '../../../components/data/Money';
import { EmptyState, ErrorState, SkeletonCards } from '../../../components/data/States';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { FormField } from '../../../components/ui/fields/FormField';
import { MoneyInput } from '../../../components/ui/fields/MoneyInput';
import { TextInput } from '../../../components/ui/fields/TextInput';
import { useToast } from '../../../components/ui/Toast';

/** One row per active employee with the fixed salary and an edit button. */
export function FixedSalaryList() {
  const { t } = useT();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<FixedSalaryDto | null>(null);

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

  return (
    <section className="space-y-3">
      <p className="text-sm text-muted">{t('salary.fixedHint')}</p>
      <TextInput
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t('common.search')}
        aria-label={t('common.search')}
      />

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
              <button
                type="button"
                onClick={() => setEditing(row)}
                aria-label={`${t('salary.editFixed')}: ${row.employee.name}`}
                className="touch inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-neutral-soft hover:text-ink"
              >
                <Pencil size={17} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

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
