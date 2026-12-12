import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type { AdvanceDto } from '../../../api/types';
import { useT } from '../../../i18n';
import { todayISO } from '../../../lib/format';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { FormField } from '../../../components/ui/fields/FormField';
import { MoneyInput } from '../../../components/ui/fields/MoneyInput';
import { SearchSelect } from '../../../components/ui/fields/SearchSelect';
import { Textarea } from '../../../components/ui/fields/Textarea';
import { formatEmployeeCode } from '../../../lib/employeeCode';

export interface EmployeeLookup {
  id: string;
  employeeCode: string;
  name: string;
  designation: string;
}

interface AdvanceDialogProps {
  /** null = new advance */
  advance: AdvanceDto | null;
  employees: EmployeeLookup[];
  employeesLoading: boolean;
  onClose: () => void;
}

/** Mounted only while open, so every opening starts with fresh values. */
export function AdvanceDialog({ advance, employees, employeesLoading, onClose }: AdvanceDialogProps) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const [employeeId, setEmployeeId] = useState(advance?.employee.id ?? '');
  const [amount, setAmount] = useState<number | null>(advance?.amountPaise ?? null);
  const [date, setDate] = useState(advance?.date ?? todayISO());
  const [note, setNote] = useState(advance?.note ?? '');
  const [submitted, setSubmitted] = useState(false);

  const errors = {
    employee: employeeId ? '' : t('advance.required'),
    amount: amount !== null && amount > 0 ? '' : t('advance.amountRequired'),
    date: date && date <= todayISO() ? '' : t('advance.dateInvalid'),
  };

  const mutation = useMutation({
    mutationFn: () => {
      const values = { amountPaise: amount as number, date, note: note.trim() || null };
      return advance
        ? api.patch<AdvanceDto>(`/advances/${advance.id}`, values)
        : api.post<AdvanceDto>('/advances', { employeeId, ...values });
    },
    onSuccess: async () => {
      await invalidate(queryClient, 'salary');
      onClose();
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (errors.employee || errors.amount || errors.date || mutation.isPending) return;
    mutation.mutate();
  }

  return (
    <Dialog open onClose={onClose} title={advance ? t('advance.edit') : t('advance.give')}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-muted">{t('advance.hint')}</p>

        <FormField label={t('salary.employee')} htmlFor="advance-employee" required error={submitted ? errors.employee : ''}>
          {advance ? (
            <p id="advance-employee" className="text-sm font-medium text-ink">
              {advance.employee.name} · {formatEmployeeCode(advance.employee.employeeCode)}
            </p>
          ) : (
            <SearchSelect<EmployeeLookup>
              id="advance-employee"
              value={employeeId || null}
              onChange={(id) => setEmployeeId(id ?? '')}
              items={employees}
              loading={employeesLoading}
              getId={(employee) => employee.id}
              getLabel={(employee) => employee.name}
              getSublabel={(employee) => `${formatEmployeeCode(employee.employeeCode)} · ${employee.designation}`}
              placeholder={t('salaryAdd.employeePlaceholder')}
              emptyText={t('salary.noResults')}
            />
          )}
        </FormField>

        <FormField label={t('advance.amount')} htmlFor="advance-amount" required error={submitted ? errors.amount : ''}>
          <MoneyInput id="advance-amount" value={amount} onChange={setAmount} />
        </FormField>

        <FormField label={t('advance.date')} htmlFor="advance-date" required error={submitted ? errors.date : ''}>
          <DateInput id="advance-date" value={date} onChange={setDate} max={todayISO()} />
        </FormField>

        <FormField label={t('advance.note')} htmlFor="advance-note">
          <Textarea id="advance-note" value={note} onChange={(event) => setNote(event.currentTarget.value)} maxLength={300} showCount rows={3} />
        </FormField>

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
