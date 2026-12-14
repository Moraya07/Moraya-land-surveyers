import { categoryText } from '../../../lib/categories';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { z } from 'zod';

import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type {
  AuditItem,
  EmployeeDetail,
  ExpenseListItem,
  ListMeta,
  SalaryDto,
  AdvanceDto,
  WorkEntryListItem,
} from '../../../api/types';
import { useAuth } from '../../../api/session';
import { Avatar } from '../../../components/data/Avatar';
import { Checkbox } from '../../../components/ui/fields/Checkbox';
import { useWorkBulkReview } from '../../../components/work/useWorkBulkReview';
import { PayAllPending } from '../salary/PayAllPending';
import { DateText } from '../../../components/data/DateText';
import { KeyValueList } from '../../../components/data/KeyValueList';
import { PageHeader } from '../../../components/data/PageHeader';
import { Section } from '../../../components/data/Section';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { Tabs } from '../../../components/data/Tabs';
import { EmptyState, ErrorState, SkeletonBlock } from '../../../components/data/States';
import { ActionMenu } from '../../../components/ui/ActionMenu';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { ReasonDialog } from '../../../components/ui/ReasonDialog';
import { useToast } from '../../../components/ui/Toast';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { FormField } from '../../../components/ui/fields/FormField';
import { PasswordInput } from '../../../components/ui/fields/PasswordInput';
import { Switch } from '../../../components/ui/fields/Switch';
import { TextInput } from '../../../components/ui/fields/TextInput';
import { useT } from '../../../i18n';
import { formatDateTime, formatMoney, formatMonth, todayISO, formatDate } from '../../../lib/format';
import { formatEmployeeCode } from '../../../lib/employeeCode';
import { eighteenthBirthday, joinsBefore18 } from '../../../lib/joiningDate';
import { useQueryParams } from '../../../lib/useQueryParams';

const TAB_DEFAULTS = { tab: 'profile' };
const ACTIVITY_PAGE_SIZE = 10;
const WORK_PAGE_SIZE = 10;
const EXPENSE_PAGE_SIZE = 10;
const SALARY_PAGE_SIZE = 12;

const editSchema = z.object({
  name: z.string().trim().min(2).max(100),
  designation: z.string().trim().min(2).max(60),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dateOfJoining: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  email: z.string().trim().email(),
  salaryVisible: z.boolean(),
  canBeAssistant: z.boolean(),
  aadhaar: z.string(),
});

type EditValues = z.infer<typeof editSchema>;
type DetailAction = 'deactivate' | 'revoke' | 'reactivate';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function generatePassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const random = new Uint32Array(12);
  window.crypto.getRandomValues(random);
  return Array.from(random, (value) => alphabet[value % alphabet.length]).join('');
}

function cleanAadhaar(value: string): string {
  return value.replace(/\D/g, '').slice(0, 12);
}

function formatAadhaar(value: string): string {
  return cleanAadhaar(value).replace(/(\d{4})(?=\d)/g, '$1 ');
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function getDobMax(): string {
  const [year, month, day] = todayISO().split('-').map(Number);
  const targetYear = year - 18;
  const lastDay = new Date(Date.UTC(targetYear, month, 0)).getUTCDate();
  return `${targetYear}-${String(month).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
}

function isEmployeeDetail(value: unknown): value is EmployeeDetail {
  return isRecord(value) && typeof value.id === 'string' && typeof value.employeeCode === 'string';
}

function EditEmployeeDialog({
  open,
  employee,
  onClose,
  onSave,
  loading,
  error,
}: {
  open: boolean;
  employee: EmployeeDetail;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => void;
  loading: boolean;
  error: string | null;
}) {
  const { t } = useT();
  const [values, setValues] = useState<EditValues>(() => ({
    name: employee.name,
    designation: employee.designation,
    dateOfBirth: employee.dateOfBirth,
    dateOfJoining: employee.dateOfJoining,
    email: employee.email,
    salaryVisible: employee.salaryVisible,
    canBeAssistant: employee.canBeAssistant,
    aadhaar: '',
  }));
  const [fieldError, setFieldError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setValues({
        name: employee.name,
        designation: employee.designation,
        dateOfBirth: employee.dateOfBirth,
        dateOfJoining: employee.dateOfJoining,
        email: employee.email,
        salaryVisible: employee.salaryVisible,
        canBeAssistant: employee.canBeAssistant,
        aadhaar: '',
      });
      setFieldError(null);
    }
  }, [employee, open]);

  const set = <K extends keyof EditValues>(key: K, value: EditValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  function submit() {
    const parsed = editSchema.safeParse(values);
    if (!parsed.success) {
      setFieldError(t('employeeDetails.validationEdit'));
      return;
    }
    if (values.dateOfBirth > getDobMax() || !isValidDate(values.dateOfBirth)) {
      setFieldError(t('employeeDetails.validationDob'));
      return;
    }
    if (values.dateOfJoining > todayISO() || !isValidDate(values.dateOfJoining)) {
      setFieldError(t('employeeDetails.validationJoining'));
      return;
    }

    const datesChanged =
      values.dateOfBirth !== employee.dateOfBirth ||
      values.dateOfJoining !== employee.dateOfJoining;
    // Old employees may already break the rule: check only when a date changes.
    if (datesChanged && joinsBefore18(values.dateOfBirth, values.dateOfJoining)) {
      setFieldError(t('employeeDetails.validationJoiningBefore18'));
      return;
    }

    const next = parsed.data;
    const body: Record<string, unknown> = {};

    (['name', 'designation', 'dateOfBirth', 'dateOfJoining', 'email', 'salaryVisible', 'canBeAssistant'] as const)
      .forEach((key) => {
        if (next[key] !== employee[key]) body[key] = next[key];
      });

    const aadhaar = cleanAadhaar(next.aadhaar);
    if (aadhaar) {
      if (!/^[2-9]\d{11}$/.test(aadhaar)) {
        setFieldError(t('employeeDetails.validationAadhaar'));
        return;
      }
      body.aadhaar = aadhaar;
    }

    if (Object.keys(body).length === 0) {
      onClose();
      return;
    }

    onSave(body);
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('employeeDetails.edit')}
      footer={
        <>
          <Button variant="secondary" disabled={loading} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={loading} disabled={loading} onClick={submit}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <p className="rounded-md border border-bad/40 bg-bad-soft p-3 text-sm text-bad" role="alert">
            {error}
          </p>
        )}
        {fieldError && (
          <p className="text-sm text-bad" role="alert">{fieldError}</p>
        )}

        <FormField label={t('employeeDetails.name')} htmlFor="edit-employee-name" required>
          <TextInput
            id="edit-employee-name"
            value={values.name}
            maxLength={100}
            onChange={(event) => set('name', event.currentTarget.value)}
          />
        </FormField>

        <FormField label={t('employeeDetails.designation')} htmlFor="edit-employee-designation" required>
          <TextInput
            id="edit-employee-designation"
            value={values.designation}
            maxLength={60}
            onChange={(event) => set('designation', event.currentTarget.value)}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label={t('employeeDetails.dob')} htmlFor="edit-employee-dob" required>
            <DateInput
              id="edit-employee-dob"
              value={values.dateOfBirth}
              max={getDobMax()}
              onChange={(value) => {
                set('dateOfBirth', value);
                // The joining date is now too early: clear it and say why.
                if (joinsBefore18(value, values.dateOfJoining)) {
                  set('dateOfJoining', '');
                  setFieldError(t('employeeDetails.validationJoiningBefore18'));
                }
              }}
            />
          </FormField>
          <FormField label={t('employeeDetails.joined')} htmlFor="edit-employee-joining" required>
            <DateInput
              id="edit-employee-joining"
              value={values.dateOfJoining}
              min={eighteenthBirthday(values.dateOfBirth) || undefined}
              max={todayISO()}
              onChange={(value) => set('dateOfJoining', value)}
            />
          </FormField>
        </div>

        <FormField label={t('employeeDetails.employeeCode')} htmlFor="edit-employee-code">
          <TextInput
            id="edit-employee-code"
            value={formatEmployeeCode(employee.employeeCode)}
            readOnly
            disabled
            aria-readonly="true"
          />
        </FormField>

        <FormField label={t('employeeDetails.email')} htmlFor="edit-employee-email" required>
          <TextInput
            id="edit-employee-email"
            type="email"
            value={values.email}
            onChange={(event) => set('email', event.currentTarget.value)}
          />
        </FormField>

        <FormField
          label={t('employeeDetails.replaceAadhaar')}
          htmlFor="edit-employee-aadhaar"
          hint={t('employeeDetails.aadhaarReplaceHint')}
        >
          <TextInput
            id="edit-employee-aadhaar"
            inputMode="numeric"
            autoComplete="off"
            maxLength={14}
            value={formatAadhaar(values.aadhaar)}
            onChange={(event) => set('aadhaar', cleanAadhaar(event.currentTarget.value))}
          />
        </FormField>

        <div className="rounded-lg border border-line px-3 py-3">
          <Switch
            checked={values.salaryVisible}
            onChange={(checked) => set('salaryVisible', checked)}
            label={t('employeeDetails.salaryVisible')}
          />
        </div>

        {employee.role !== 'MAIN_ADMIN' && (
          <div className="rounded-lg border border-line px-3 py-3">
            <Switch
              checked={values.canBeAssistant}
              onChange={(checked) => set('canBeAssistant', checked)}
              label={t('employeeDetails.canBeAssistant')}
            />
          </div>
        )}
      </div>
    </Dialog>
  );
}

function ResetPasswordDialog({
  open,
  onClose,
  onSave,
  loading,
  error,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (password: string) => void;
  loading: boolean;
  error: string | null;
}) {
  const { t } = useT();
  const [password, setPassword] = useState('');

  useEffect(() => {
    if (open) setPassword('');
  }, [open]);

  const valid =
    password.length >= 8 &&
    password.length <= 72 &&
    /[A-Za-z]/.test(password) &&
    /\d/.test(password);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('employeeDetails.resetPassword')}
      size="sm"
      footer={
        <>
          <Button variant="secondary" disabled={loading} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            disabled={!valid || loading}
            loading={loading}
            onClick={() => onSave(password)}
          >
            {t('employeeDetails.savePassword')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-muted">{t('employeeDetails.resetPasswordHint')}</p>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <PasswordInput
              id="employee-reset-password"
              value={password}
              onChange={(event) => setPassword(event.currentTarget.value)}
              maxLength={72}
              autoComplete="new-password"
            />
          </div>
          <Button variant="ghost" onClick={() => setPassword(generatePassword())}>
            {t('employeeDetails.generate')}
          </Button>
        </div>
        <p className="text-xs text-muted">{t('employeeDetails.passwordRules')}</p>
        {error && <p className="text-sm text-bad" role="alert">{error}</p>}
      </div>
    </Dialog>
  );
}

export function EmployeeDetailsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { t } = useT();
  const { can, isMainAdmin } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [params, setParams] = useQueryParams(TAB_DEFAULTS);
  const [editOpen, setEditOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [reasonAction, setReasonAction] = useState<DetailAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [aadhaarValue, setAadhaarValue] = useState<string | null>(null);
  const [aadhaarSeconds, setAadhaarSeconds] = useState(20);
  const [aadhaarError, setAadhaarError] = useState<string | null>(null);
  const [activityPage, setActivityPage] = useState(1);

  const detailQuery = useQuery({
    queryKey: ['employees', 'detail', id],
    queryFn: () => api.get<EmployeeDetail>(`/employees/${id}`),
    enabled: Boolean(id),
  });

  const employee = detailQuery.data;
  const isProtectedTarget = employee ? employee.role !== 'WORKER' : false;
  const isMainTarget = employee?.role === 'MAIN_ADMIN';
  const canManage = Boolean(employee && !isMainTarget && (!isProtectedTarget || isMainAdmin));
  const canSeeWork = can('work_expense_view', 'verification');
  const canSeeSalary = can('salary_management');

  const requestedTab = ['profile', 'work', 'expenses', 'salary', 'activity'].includes(params.tab)
    ? params.tab
    : 'profile';

  const activeTab =
    (requestedTab === 'work' || requestedTab === 'expenses') && !canSeeWork
      ? 'profile'
      : requestedTab === 'salary' && !canSeeSalary
        ? 'profile'
        : requestedTab;

  const workQuery = useQuery({
    queryKey: ['employees', 'work', id],
    queryFn: () => api.getList<WorkEntryListItem>(
      '/work-entries',
      { employeeId: id, page: 1, pageSize: WORK_PAGE_SIZE },
    ),
    enabled: Boolean(id && employee && activeTab === 'work' && canSeeWork),
  });

  // Approve, request changes or reject many pending entries of this employee.
  const review = useWorkBulkReview({ resetKey: id });
  const workRows = workQuery.data?.data ?? [];
  const reviewablePending = workRows.filter(review.isSelectable).length > 0;

  const expensesQuery = useQuery({
    queryKey: ['employees', 'expenses', id],
    queryFn: () => api.getList<ExpenseListItem>(
      '/expenses',
      { employeeId: id, page: 1, pageSize: EXPENSE_PAGE_SIZE },
    ),
    enabled: Boolean(id && employee && activeTab === 'expenses' && canSeeWork),
  });

  const advanceQuery = useQuery({
    queryKey: ['salary', 'advances', 'employee', id],
    queryFn: () => api.getList<AdvanceDto>('/advances', { employeeId: id, page: 1, pageSize: SALARY_PAGE_SIZE }),
    enabled: Boolean(id && employee && activeTab === 'salary' && canSeeSalary),
  });

  const salaryQuery = useQuery({
    queryKey: ['employees', 'salary', id],
    queryFn: () => api.getList<SalaryDto>(
      '/salary',
      { employeeId: id, page: 1, pageSize: SALARY_PAGE_SIZE },
    ),
    enabled: Boolean(id && employee && activeTab === 'salary' && canSeeSalary),
  });

  const activityQuery = useQuery({
    queryKey: ['employees', 'history', id, activityPage],
    queryFn: () => api.getList<AuditItem>(
      `/employees/${id}/history`,
      { page: activityPage, pageSize: ACTIVITY_PAGE_SIZE },
    ),
    enabled: Boolean(id && employee && activeTab === 'activity'),
  });

  const refreshEmployee = useCallback(async () => {
    await invalidate(queryClient, 'employees', 'lookup');
    await queryClient.invalidateQueries({ queryKey: ['employees', 'detail', id] });
    await detailQuery.refetch();
  }, [detailQuery, id, queryClient]);

  const editMutation = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api.patch<EmployeeDetail>(`/employees/${id}`, body),
    onSuccess: async () => {
      setEditOpen(false);
      toast.success(t('employeeDetails.updated'));
      await refreshEmployee();
    },
    onError: (error: unknown) =>
      setActionError(getErrorMessage(error, t('employeeDetails.actionFailed'))),
  });

  const resetMutation = useMutation({
    mutationFn: (newPassword: string) =>
      api.post<{ message: string }>(`/employees/${id}/reset-password`, { newPassword }),
    onSuccess: async () => {
      setResetOpen(false);
      toast.success(t('employeeDetails.passwordReset'));
      setActionError(null);
      await refreshEmployee();
    },
    onError: (error: unknown) =>
      setActionError(getErrorMessage(error, t('employeeDetails.actionFailed'))),
  });

  const statusMutation = useMutation({
    mutationFn: ({ action, reason }: { action: DetailAction; reason: string }) =>
      api.post<EmployeeDetail>(
        `/employees/${id}/${action}`,
        action === 'reactivate' ? (reason ? { reason } : {}) : { reason },
      ),
    onSuccess: async (_data, variables) => {
      setReasonAction(null);
      setActionError(null);

      const messages: Record<DetailAction, string> = {
        deactivate: t('employeeDetails.deactivated'),
        revoke: t('employeeDetails.revoked'),
        reactivate: t('employeeDetails.reactivated'),
      };

      toast.success(messages[variables.action]);
      await refreshEmployee();
    },
    onError: (error: unknown) =>
      setActionError(getErrorMessage(error, t('employeeDetails.actionFailed'))),
  });

  const aadhaarMutation = useMutation({
    mutationFn: () =>
      api.get<{ aadhaar: string; formatted: string }>(`/employees/${id}/aadhaar`),
    onSuccess: (result) => {
      setAadhaarValue(result.formatted);
      setAadhaarSeconds(20);
      setAadhaarError(null);
    },
    onError: (error: unknown) =>
      setAadhaarError(getErrorMessage(error, t('employeeDetails.aadhaarFailed'))),
  });

  useEffect(() => {
    document.title = `${employee?.name ?? t('employeeDetails.title')} | Moraya`;
  }, [employee?.name, t]);

  useEffect(() => {
    if (!aadhaarValue) return;

    const timer = window.setInterval(() => {
      setAadhaarSeconds((seconds) => {
        if (seconds <= 1) {
          setAadhaarValue(null);
          return 0;
        }
        return seconds - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [aadhaarValue]);

  useEffect(() => () => setAadhaarValue(null), []);

  const tabs = useMemo(() => [
    { key: 'profile', label: t('employeeDetails.profile') },
    { key: 'work', label: t('employeeDetails.work'), hidden: !canSeeWork },
    { key: 'expenses', label: t('employeeDetails.expenses'), hidden: !canSeeWork },
    { key: 'salary', label: t('employeeDetails.salary'), hidden: !canSeeSalary },
    { key: 'activity', label: t('employeeDetails.activity') },
  ], [canSeeSalary, canSeeWork, t]);

  if (detailQuery.isPending) {
    return (
      <div className="space-y-4">
        <SkeletonBlock h="h-8" w="w-64" />
        <Section>
          <div className="flex items-center gap-4">
            <SkeletonBlock h="h-16" w="w-16" />
            <div className="flex-1 space-y-2">
              <SkeletonBlock w="w-48" />
              <SkeletonBlock w="w-32" />
            </div>
          </div>
        </Section>
        <Section>
          <SkeletonBlock h="h-6" w="w-40" />
          <div className="mt-5 grid grid-cols-2 gap-5">
            <SkeletonBlock h="h-8" />
            <SkeletonBlock h="h-8" />
            <SkeletonBlock h="h-8" />
            <SkeletonBlock h="h-8" />
          </div>
        </Section>
      </div>
    );
  }

  if (detailQuery.isError || !employee || !isEmployeeDetail(employee)) {
    const status = isRecord(detailQuery.error) && typeof detailQuery.error.status === 'number'
      ? detailQuery.error.status
      : undefined;

    if (status === 404) {
      return (
        <Section>
          <EmptyState
            title={t('employeeDetails.notFound')}
            action={
              <Link to="/admin/employees" className="text-sm font-medium text-primary hover:underline">
                {t('common.back')}
              </Link>
            }
          />
        </Section>
      );
    }

    return (
      <ErrorState
        error={detailQuery.error ?? new Error(t('employeeDetails.notFound'))}
        onRetry={() => void detailQuery.refetch()}
      />
    );
  }

  const roleTargetNote = isProtectedTarget && !isMainAdmin;
  const fixedMainNote = isMainTarget;
  const canManageTarget = canManage && can('employee_management');

  const actionItems = [
    {
      label: t('employeeDetails.edit'),
      onClick: () => {
        setActionError(null);
        setEditOpen(true);
      },
      hidden: !canManageTarget,
    },
    {
      label: t('employeeDetails.resetPassword'),
      onClick: () => {
        setActionError(null);
        setResetOpen(true);
      },
      hidden: !canManageTarget,
    },
    {
      label: t('employeeDetails.deactivate'),
      onClick: () => {
        setActionError(null);
        setReasonAction('deactivate');
      },
      danger: true,
      hidden: !canManageTarget || employee.status !== 'ACTIVE',
    },
    {
      label: t('employeeDetails.revoke'),
      onClick: () => {
        setActionError(null);
        setReasonAction('revoke');
      },
      danger: true,
      hidden: !canManageTarget || !['ACTIVE', 'INACTIVE'].includes(employee.status),
    },
    {
      label: t('employeeDetails.reactivate'),
      onClick: () => {
        setActionError(null);
        setReasonAction('reactivate');
      },
      hidden: !canManageTarget || !(
        employee.status === 'INACTIVE' ||
        (employee.status === 'REVOKED' && isMainAdmin)
      ),
    },
  ];

  const profileItems = [
    { label: t('employeeDetails.name'), value: employee.name },
    { label: t('employeeDetails.employeeCode'), value: formatEmployeeCode(employee.employeeCode) },
    { label: t('employeeDetails.email'), value: employee.email },
    { label: t('employeeDetails.designation'), value: employee.designation },
    { label: t('employeeDetails.dob'), value: <DateText value={employee.dateOfBirth} /> },
    { label: t('employeeDetails.joined'), value: <DateText value={employee.dateOfJoining} /> },
    { label: t('employeeDetails.role'), value: <StatusBadge kind="role" status={employee.role} /> },
    { label: t('employeeDetails.status'), value: <StatusBadge kind="employee" status={employee.status} /> },
    { label: t('employeeDetails.salaryVisible'), value: employee.salaryVisible ? t('common.yes') : t('common.no') },
    {
      label: t('employeeDetails.canBeAssistant'),
      value: employee.canBeAssistant ? t('common.yes') : t('common.no'),
      hidden: employee.role === 'MAIN_ADMIN',
    },
    { label: t('employeeDetails.aadhaar'), value: employee.aadhaarMasked },
    { label: t('employeeDetails.createdBy'), value: employee.createdBy?.name ?? '—' },
    { label: t('employeeDetails.createdAt'), value: <DateText value={employee.createdAt} withTime /> },
  ];

  const activityMeta: ListMeta | undefined = activityQuery.data?.meta;

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('employeeDetails.title')}
        backTo="/admin/employees"
        actions={<ActionMenu items={actionItems} label={t('common.actions')} />}
      />

      <Section>
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={employee.name} employeeId={employee.id} photoVersion={employee.photoUpdatedAt} size={64} />
          <div className="min-w-0 flex-1">
            <h2 className="break-words text-lg font-semibold text-ink">{employee.name}</h2>
            <p className="mt-1 text-sm text-muted">{formatEmployeeCode(employee.employeeCode)}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <StatusBadge kind="role" status={employee.role} />
              <StatusBadge kind="employee" status={employee.status} />
            </div>
          </div>
        </div>

        {employee.status !== 'ACTIVE' && employee.statusReason && (
          <div className="mt-4 rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-sm text-warn" role="status">
            <span className="font-medium">{t('employeeDetails.statusReason')}: </span>
            {employee.statusReason}
          </div>
        )}

        {fixedMainNote && (
          <p className="mt-4 rounded-md bg-neutral-soft px-3 py-2 text-sm text-muted">
            {t('employeeDetails.mainFixed')}
          </p>
        )}

        {!fixedMainNote && roleTargetNote && (
          <p className="mt-4 rounded-md bg-neutral-soft px-3 py-2 text-sm text-muted">
            {t('employeeDetails.onlyMain')}
          </p>
        )}
      </Section>

      <Tabs
        tabs={tabs}
        value={activeTab}
        onChange={(tab) => {
          setActivityPage(1);
          setParams({ tab });
        }}
        ariaLabel={t('employeeDetails.tabs')}
      />

      {activeTab === 'profile' && (
        <Section
          title={t('employeeDetails.profile')}
          actions={isMainAdmin ? (
            <Button
              size="sm"
              variant="secondary"
              loading={aadhaarMutation.isPending}
              disabled={aadhaarMutation.isPending}
              onClick={() => {
                setAadhaarError(null);
                setAadhaarValue(null);
                aadhaarMutation.mutate();
              }}
            >
              {t('employeeDetails.showAadhaar')}
            </Button>
          ) : undefined}
        >
          <KeyValueList items={profileItems} columns={2} />

          {isMainAdmin && (
            <p className="mt-4 text-xs text-muted">{t('employeeDetails.aadhaarAudit')}</p>
          )}

          {aadhaarError && (
            <p className="mt-3 text-sm text-bad" role="alert">{aadhaarError}</p>
          )}

          {aadhaarValue && (
            <div className="mt-4 rounded-lg border border-warn/40 bg-warn-soft p-3" role="status" aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-warn">
                  {t('employeeDetails.aadhaarRevealed')}
                </span>
                <span className="text-xs tabular text-warn">
                  {t('employeeDetails.hiding', { seconds: aadhaarSeconds })}
                </span>
              </div>
              <p className="mt-2 font-mono text-lg tracking-wider text-ink">{aadhaarValue}</p>
            </div>
          )}
        </Section>
      )}

      {activeTab === 'work' && canSeeWork && (
        <Section
          title={t('employeeDetails.work')}
          actions={
            <div className="flex items-center gap-3">
              {review.allowed && (reviewablePending || review.selecting) && review.selectButton}
              <Link
                className="text-sm font-medium text-primary hover:underline"
                to={`/admin/work?employeeId=${encodeURIComponent(id)}`}
              >
                {t('employeeDetails.viewAll')}
              </Link>
            </div>
          }
        >
          {workQuery.isPending ? (
            <SkeletonBlock h="h-24" />
          ) : workQuery.isError ? (
            <ErrorState error={workQuery.error} onRetry={() => void workQuery.refetch()} />
          ) : workQuery.data?.data.length ? (
            <div className="divide-y divide-line">
              {workQuery.data.data.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                >
                  {review.selecting && (
                    <Checkbox
                      checked={review.selection.isSelected(item.id)}
                      disabled={!review.isSelectable(item)}
                      onChange={(checked) => review.selection.toggle(item.id, checked)}
                      label=""
                      ariaLabel={t('bulk.selectRow')}
                    />
                  )}
                  <Link
                    to={`/admin/work/${item.id}`}
                    className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">{item.entryNo} · {item.site.name}</p>
                      <p className="mt-1 text-xs text-muted">
                        <DateText value={item.workDate} /> · {item.site.clientName}
                      </p>
                    </div>
                    <StatusBadge kind="verification" status={item.status} />
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title={t('employeeDetails.noWork')} />
          )}

          {review.panel(workRows)}
          {review.selecting && <div className="h-20" aria-hidden="true" />}
        </Section>
      )}

      {activeTab === 'expenses' && canSeeWork && (
        <Section
          title={t('employeeDetails.expenses')}
          actions={
            <Link
              className="text-sm font-medium text-primary hover:underline"
              to={`/admin/expenses?employeeId=${encodeURIComponent(id)}`}
            >
              {t('employeeDetails.viewAll')}
            </Link>
          }
        >
          {expensesQuery.isPending ? (
            <SkeletonBlock h="h-24" />
          ) : expensesQuery.isError ? (
            <ErrorState error={expensesQuery.error} onRetry={() => void expensesQuery.refetch()} />
          ) : expensesQuery.data?.data.length ? (
            <div className="divide-y divide-line">
              {expensesQuery.data.data.map((item) => (
                <Link
                  key={item.id}
                  to={`/admin/expenses/${item.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{item.expenseNo} · {item.site.name}</p>
                    <p className="mt-1 text-xs text-muted">
                      <DateText value={item.expenseDate} /> · {categoryText(item, t)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold tabular text-ink">{formatMoney(item.amountPaise)}</span>
                    <StatusBadge kind="verification" status={item.status} />
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState title={t('employeeDetails.noExpenses')} />
          )}
        </Section>
      )}

      {activeTab === 'salary' && canSeeSalary && (
        <Section
          title={t('employeeDetails.salary')}
          actions={
            <div className="flex items-center gap-3">
              <PayAllPending employeeId={id} />
              <Link
                className="text-sm font-medium text-primary hover:underline"
                to={`/admin/salary?employeeId=${encodeURIComponent(id)}`}
              >
                {t('employeeDetails.viewAll')}
              </Link>
            </div>
          }
        >
          {salaryQuery.isPending ? (
            <SkeletonBlock h="h-24" />
          ) : salaryQuery.isError ? (
            <ErrorState error={salaryQuery.error} onRetry={() => void salaryQuery.refetch()} />
          ) : salaryQuery.data?.data.length ? (
            <div className="divide-y divide-line">
              {salaryQuery.data.data.map((item) => (
                <Link
                  key={item.id}
                  to={`/admin/salary/${item.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{formatMonth(item.periodMonth)}</p>
                    <p className="mt-1 text-xs text-muted">
                      {t('employeeDetails.pending')}: {formatMoney(item.pendingPaise)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold tabular text-ink">{formatMoney(item.amountPaise)}</span>
                    <StatusBadge kind="salary" status={item.status} />
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState title={t('employeeDetails.noSalary')} />
          )}
        </Section>
      )}

      {activeTab === 'salary' && canSeeSalary && (
        <Section
          title={t('advance.tab')}
          actions={
            <Link
              className="text-sm font-medium text-primary hover:underline"
              to={`/admin/salary?tab=advance&employeeId=${encodeURIComponent(id)}`}
            >
              {t('employeeDetails.viewAll')}
            </Link>
          }
        >
          {advanceQuery.isPending ? (
            <SkeletonBlock h="h-24" />
          ) : advanceQuery.isError ? (
            <ErrorState error={advanceQuery.error} onRetry={() => void advanceQuery.refetch()} />
          ) : advanceQuery.data?.data.length ? (
            <div className="divide-y divide-line">
              {advanceQuery.data.data.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{formatDate(item.date)}</p>
                    {item.note && <p className="mt-1 text-xs text-muted">{item.note}</p>}
                  </div>
                  <span className="text-sm font-semibold tabular text-ink">{formatMoney(item.amountPaise)}</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title={t('advance.empty')} />
          )}
        </Section>
      )}

      {activeTab === 'activity' && (
        <Section title={t('employeeDetails.activity')}>
          {activityQuery.isPending ? (
            <SkeletonBlock h="h-28" />
          ) : activityQuery.isError ? (
            <ErrorState error={activityQuery.error} onRetry={() => void activityQuery.refetch()} />
          ) : activityQuery.data?.data.length ? (
            <>
              <ol className="divide-y divide-line">
                {activityQuery.data.data.map((item) => (
                  <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-sm font-medium text-ink">{item.summary}</p>
                    <p className="mt-1 text-xs text-muted">
                      {item.actor?.name ?? t('employeeDetails.system')} · {formatDateTime(item.createdAt)}
                    </p>
                    {item.reason && (
                      <p className="mt-1 text-xs text-muted">
                        {t('employeeDetails.reason')}: {item.reason}
                      </p>
                    )}
                  </li>
                ))}
              </ol>

              {activityMeta && activityMeta.totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={activityPage <= 1}
                    onClick={() => setActivityPage((page) => Math.max(1, page - 1))}
                  >
                    {t('common.previous')}
                  </Button>
                  <span className="text-xs tabular text-muted">
                    {t('employeeDetails.pageOf', { page: activityMeta.page, pages: activityMeta.totalPages })}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={activityPage >= activityMeta.totalPages}
                    onClick={() => setActivityPage((page) => Math.min(activityMeta.totalPages, page + 1))}
                  >
                    {t('common.next')}
                  </Button>
                </div>
              )}
            </>
          ) : (
            <EmptyState title={t('employeeDetails.noActivity')} />
          )}
        </Section>
      )}

      <EditEmployeeDialog
        open={editOpen}
        employee={employee}
        onClose={() => setEditOpen(false)}
        onSave={(body) => editMutation.mutate(body)}
        loading={editMutation.isPending}
        error={editMutation.isError
          ? getErrorMessage(editMutation.error, t('employeeDetails.actionFailed'))
          : null}
      />

      <ResetPasswordDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onSave={(password) => resetMutation.mutate(password)}
        loading={resetMutation.isPending}
        error={resetMutation.isError
          ? getErrorMessage(resetMutation.error, t('employeeDetails.actionFailed'))
          : null}
      />

      <ReasonDialog
        open={reasonAction !== null}
        title={
          reasonAction === 'deactivate'
            ? t('employeeDetails.deactivate')
            : reasonAction === 'revoke'
              ? t('employeeDetails.revoke')
              : t('employeeDetails.reactivate')
        }
        message={
          reasonAction === 'deactivate'
            ? t('employeeDetails.deactivateConfirm')
            : reasonAction === 'revoke'
              ? t('employeeDetails.revokeConfirm')
              : t('employeeDetails.reactivateConfirm')
        }
        label={t('employeeDetails.reasonLabel')}
        minLength={reasonAction === 'reactivate' ? 0 : 5}
        maxLength={300}
        confirmLabel={t('common.confirm')}
        danger={reasonAction !== 'reactivate'}
        loading={statusMutation.isPending}
        error={actionError ?? undefined}
        onClose={() => {
          if (!statusMutation.isPending) {
            setReasonAction(null);
            setActionError(null);
          }
        }}
        onSubmit={(reason) => {
          if (reasonAction) statusMutation.mutate({ action: reasonAction, reason });
        }}
      />
    </div>
  );
}