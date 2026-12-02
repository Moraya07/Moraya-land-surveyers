import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type { SalaryDto, SalaryStatus } from '../../../api/types';
import { useT } from '../../../i18n';
import { currentMonth, todayISO } from '../../../lib/format';
import { PageHeader } from '../../../components/data/PageHeader';
import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/fields/FormField';
import { SearchSelect } from '../../../components/ui/fields/SearchSelect';
import { MonthInput, DateInput } from '../../../components/ui/fields/DateInput';
import { MoneyInput } from '../../../components/ui/fields/MoneyInput';
import { Select } from '../../../components/ui/fields/Select';
import { Textarea } from '../../../components/ui/fields/Textarea';

interface EmployeeLookup {
  id: string;
  employeeCode: string;
  name: string;
  designation: string;
}

type SalaryFormStatus = Exclude<SalaryStatus, 'CANCELLED'>;

function getErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

export function AddSalaryPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [employeeId, setEmployeeId] = useState('');
  const [month, setMonth] = useState(currentMonth());
  const [amountPaise, setAmountPaise] = useState<number | null>(null);
  const [status, setStatus] = useState<SalaryFormStatus>('PENDING');
  const [paidAmountPaise, setPaidAmountPaise] = useState<number | null>(null);
  const [creditedDate, setCreditedDate] = useState(todayISO());
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const employeesQuery = useQuery({
    queryKey: ['salary', 'employee-lookup'],
    queryFn: () => api.get<EmployeeLookup[]>('/employees/lookup'),
    staleTime: 5 * 60 * 1000,
  });
  const employees = useMemo(() => employeesQuery.data ?? [], [employeesQuery.data]);

  const mutation = useMutation({
    mutationFn: () => {
      if (amountPaise === null || amountPaise <= 0) {
        throw new Error(t('salaryAdd.amountRequired'));
      }
      if (!employeeId || !month) throw new Error(t('salaryAdd.required'));
      if (status === 'PARTIALLY_PAID' &&
        (paidAmountPaise === null || paidAmountPaise <= 0 || paidAmountPaise >= amountPaise)) {
        throw new Error(t('salaryAdd.paidValidation'));
      }
      if (status !== 'PENDING' && (!creditedDate || creditedDate > todayISO())) {
        throw new Error(t('salaryAdd.creditedValidation'));
      }

      const payload = {
        employeeId,
        periodMonth: month,
        amountPaise,
        status,
        ...(status === 'PARTIALLY_PAID' ? { paidAmountPaise: paidAmountPaise as number } : {}),
        ...(status !== 'PENDING' ? { creditedDate } : {}),
        ...(remarks.trim() ? { remarks: remarks.trim() } : {}),
      };
      return api.post<SalaryDto>('/salary', payload);
    },
    onSuccess: async (salary) => {
      await invalidate(queryClient, 'salary', 'dashboard');
      navigate(`/admin/salary/${salary.id}`);
    },
    onError: (mutationError) => {
      if (getErrorCode(mutationError) === 'DUPLICATE') {
        setFieldErrors((current) => ({ ...current, month: t('salaryAdd.duplicate') }));
        setError('');
        return;
      }
      setError(mutationError instanceof Error ? mutationError.message : t('salaryAdd.error'));
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setFieldErrors({});
    if (!employeeId) setFieldErrors((current) => ({ ...current, employeeId: t('salaryAdd.required') }));
    if (!month) setFieldErrors((current) => ({ ...current, month: t('salaryAdd.required') }));
    if (amountPaise === null || amountPaise <= 0) setFieldErrors((current) => ({ ...current, amount: t('salaryAdd.amountRequired') }));
    if (status === 'PARTIALLY_PAID' &&
      (paidAmountPaise === null || paidAmountPaise <= 0 || amountPaise === null || paidAmountPaise >= amountPaise)) {
      setFieldErrors((current) => ({ ...current, paid: t('salaryAdd.paidValidation') }));
    }
    if (status !== 'PENDING' && (!creditedDate || creditedDate > todayISO())) {
      setFieldErrors((current) => ({ ...current, credited: t('salaryAdd.creditedValidation') }));
    }
    if (!employeeId || !month || amountPaise === null || amountPaise <= 0 ||
      (status === 'PARTIALLY_PAID' && (paidAmountPaise === null || paidAmountPaise <= 0 || paidAmountPaise >= amountPaise)) ||
      (status !== 'PENDING' && (!creditedDate || creditedDate > todayISO()))) return;
    mutation.mutate();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={t('salaryAdd.title')} backTo="/admin/salary" />
      <form onSubmit={submit} className="space-y-5 rounded-lg border border-line bg-surface p-4 sm:p-6" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label={t('salaryAdd.employee')} htmlFor="salary-employee" required error={fieldErrors.employeeId}>
            <SearchSelect<EmployeeLookup>
              id="salary-employee"
              value={employeeId || null}
              onChange={(id) => { setEmployeeId(id ?? ''); setFieldErrors((current) => ({ ...current, employeeId: '' })); }}
              items={employees}
              getId={(employee) => employee.id}
              getLabel={(employee) => employee.name}
              getSublabel={(employee) => `${employee.employeeCode} · ${employee.designation}`}
              loading={employeesQuery.isLoading}
              placeholder={t('salaryAdd.employeePlaceholder')}
              emptyText={t('salaryAdd.noEmployees')}
              invalid={Boolean(fieldErrors.employeeId)}
            />
          </FormField>
          <FormField label={t('salaryAdd.month')} htmlFor="salary-month" required error={fieldErrors.month}>
            <MonthInput id="salary-month" value={month} onChange={(value) => { setMonth(value); setFieldErrors((current) => ({ ...current, month: '' })); }} max={currentMonth()} invalid={Boolean(fieldErrors.month)} required />
          </FormField>
          <FormField label={t('salaryAdd.amount')} htmlFor="salary-amount" required error={fieldErrors.amount}>
            <MoneyInput id="salary-amount" value={amountPaise} onChange={setAmountPaise} invalid={Boolean(fieldErrors.amount)} required />
          </FormField>
          <FormField label={t('salaryAdd.status')} htmlFor="salary-status" required>
            <Select id="salary-status" value={status} onChange={(value) => setStatus(value as SalaryFormStatus)} options={[
              { value: 'PENDING', label: t('status.PENDING') },
              { value: 'PAID', label: t('status.PAID') },
              { value: 'PARTIALLY_PAID', label: t('status.PARTIALLY_PAID') },
            ]} />
          </FormField>
          {status === 'PARTIALLY_PAID' && (
            <FormField label={t('salaryAdd.paid')} htmlFor="salary-paid" required error={fieldErrors.paid}>
              <MoneyInput id="salary-paid" value={paidAmountPaise} onChange={setPaidAmountPaise} invalid={Boolean(fieldErrors.paid)} required />
            </FormField>
          )}
          {status !== 'PENDING' && (
            <FormField label={t('salaryAdd.credited')} htmlFor="salary-credited" required error={fieldErrors.credited}>
              <DateInput id="salary-credited" value={creditedDate} onChange={setCreditedDate} max={todayISO()} invalid={Boolean(fieldErrors.credited)} required />
            </FormField>
          )}
          <FormField label={t('salaryAdd.remarks')} htmlFor="salary-remarks" className="sm:col-span-2">
            <Textarea id="salary-remarks" value={remarks} onChange={(event) => setRemarks(event.currentTarget.value)} maxLength={300} showCount rows={3} />
          </FormField>
        </div>
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <Button type="button" variant="secondary" onClick={() => navigate('/admin/salary')}>{t('common.cancel')}</Button>
          <Button type="submit" loading={mutation.isPending}>{t('salaryAdd.save')}</Button>
        </div>
      </form>
    </div>
  );
}