import { MobileFilters } from '../../../components/data/MobileFilters';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type { AdvanceDto, SalaryDto, SalarySummary, ListMeta } from '../../../api/types';
import { useQueryParams } from '../../../lib/useQueryParams';
import { useDebounced } from '../../../lib/useDebounced';
import { useT } from '../../../i18n';
import { formatMonth } from '../../../lib/format';
import { currentMonthIST } from '../../../lib/payingBalance';
import { runInChunks, type BulkResult } from '../../../lib/bulk';
import { useSelection } from '../../../lib/useSelection';
import {
  actionAmount,
  collectOpen,
  eligibleFor,
  isOpen,
  SALARY_FETCH_SIZE,
  type SalaryBulkAction,
} from '../../../lib/salaryBulk';

import { PageHeader } from '../../../components/data/PageHeader';
import { SummaryStrip } from '../../../components/data/SummaryStrip';
import { ResponsiveList } from '../../../components/data/ResponsiveList';
import { Pagination } from '../../../components/data/Pagination';
import { Money } from '../../../components/data/Money';
import { DateText } from '../../../components/data/DateText';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { BulkActionBar } from '../../../components/data/BulkActionBar';
import { BulkResultDialog } from '../../../components/data/BulkResultDialog';
import { useToast } from '../../../components/ui/Toast';

import { SearchSelect } from '../../../components/ui/fields/SearchSelect';
import { Select } from '../../../components/ui/fields/Select';
import { MonthInput } from '../../../components/ui/fields/DateInput';
import { TextInput } from '../../../components/ui/fields/TextInput';
import { Button } from '../../../components/ui/Button';
import { Tabs } from '../../../components/data/Tabs';
import { AdvanceDialog } from './AdvanceDialog';
import { AdvanceList } from './AdvanceList';
import { SalaryBulkDialog } from './SalaryBulkDialog';
import { FixedSalaryList } from './FixedSalaryList';
import { MonthlyTotals } from './MonthlyTotals';
import { formatEmployeeCode } from '../../../lib/employeeCode';

interface EmployeeLookup {
  id: string;
  employeeCode: string;
  name: string;
  designation: string;
}

const defaults = {
  tab: 'salary',
  q: '',
  employeeId: '',
  status: '',
  fromMonth: '',
  toMonth: '',
  sort: 'periodMonth:desc',
  page: '1',
};

const PAGE_SIZE = 25;

const BULK_PATHS: Record<SalaryBulkAction, string> = {
  PAID: '/salary/bulk-mark-paid',
  PENDING: '/salary/bulk-mark-pending',
  CANCEL: '/salary/bulk-cancel',
};

type SalaryMeta = Omit<ListMeta, 'totals'> & {
  totals?: {
    amountPaise?: number;
    paidPaise?: number;
    pendingPaise?: number;
  };
  summary?: SalarySummary;
};

export function SalaryPage() {
  const { t } = useT();
  const navigate = useNavigate();

  const [params, setParams] = useQueryParams(defaults);
  const q = useDebounced(params.q, 300);
  const advanceTab = params.tab === 'advance';
  const fixedTab = params.tab === 'fixed';
  const salaryTab = !advanceTab && !fixedTab;
  // undefined = closed, null = new advance, otherwise the one being edited
  const [editing, setEditing] = useState<AdvanceDto | null | undefined>(undefined);
  const sharedFilters = {
    employeeId: params.employeeId,
    fromMonth: params.fromMonth,
    toMonth: params.toMonth,
    q,
  };

  const employees = useQuery({
    queryKey: ['salary', 'employee-lookup'],
    queryFn: () =>
      api.get<EmployeeLookup[]>('/employees/lookup'),
  });

  const result = useQuery({
    queryKey: ['salary', 'list', params, q],
    queryFn: () =>
      api.getList<SalaryDto>('/salary', {
        employeeId: params.employeeId,
        status: params.status,
        fromMonth: params.fromMonth,
        toMonth: params.toMonth,
        q,
        sort: params.sort,
        page: Number(params.page),
        pageSize: PAGE_SIZE,
      }),
    enabled: salaryTab,
    // Changing the month keeps the old rows on screen until the new ones arrive.
    placeholderData: keepPreviousData,
  });

  const rows = result.data?.data ?? [];

  const toast = useToast();
  const queryClient = useQueryClient();
  const [selectMode, setSelectMode] = useState(false);
  const [bulkAction, setBulkAction] = useState<SalaryBulkAction | null>(null);
  const [processed, setProcessed] = useState(0);
  const [failures, setFailures] = useState<BulkResult['failed']>([]);
  // Names kept from the moment of sending: the list reloads afterwards.
  const [sentNames, setSentNames] = useState(new Map<string, string>());
  const selecting = salaryTab && selectMode;

  // Cleared by itself when the tab, page, sort, a filter or the search changes.
  const selection = useSelection({
    resetKey: JSON.stringify([params, q]),
  });

  // Every record under these filters that can be changed, all pages.
  const open = useQuery({
    queryKey: ['salary', 'open', params.employeeId, params.status, params.fromMonth, params.toMonth, q],
    queryFn: () =>
      collectOpen(params.status, (status, page) =>
        api.getList<SalaryDto>('/salary', {
          employeeId: params.employeeId,
          status,
          fromMonth: params.fromMonth,
          toMonth: params.toMonth,
          q,
          page,
          pageSize: SALARY_FETCH_SIZE,
        }),
      ),
    enabled: selecting,
  });

  const matching = open.data ?? [];
  // While the old page is still on screen its rows must not be ticked.
  const stale = result.isPlaceholderData;
  const pageIds = stale ? [] : rows.filter(isOpen).map((row) => row.id);

  const known = new Map(
    [...matching, ...rows].map((row) => [row.id, row]),
  );
  const selectedRows = selection.selectedIds.flatMap((id) => {
    const row = known.get(id);
    return row ? [row] : [];
  });
  const allMatchingSelected = matching.every((row) => selection.isSelected(row.id));

  const bulkRows = bulkAction ? eligibleFor(bulkAction, selectedRows) : [];

  const bulkMutation = useMutation({
    mutationFn: (input: {
      action: SalaryBulkAction;
      ids: string[];
      creditedDate: string;
      reason: string;
    }) =>
      // Sent in chunks of the batch size, one after another.
      runInChunks(
        input.ids,
        (ids) =>
          api.post<BulkResult>(BULK_PATHS[input.action], {
            ids,
            // Only "mark paid" takes a date; the other routes refuse it.
            ...(input.action === 'PAID' ? { creditedDate: input.creditedDate } : {}),
            ...(input.reason ? { reason: input.reason } : {}),
          }),
        { onProgress: setProcessed },
      ),
    onSuccess: async (outcome) => {
      selection.clear();
      setSelectMode(false);
      setBulkAction(null);

      const counts = { done: outcome.done.length, failed: outcome.failed.length };

      if (counts.failed > 0) {
        toast.error(t('salary.bulkResult', counts));
      } else {
        toast.success(t('salary.bulkResult', counts));
      }

      setFailures(outcome.failed);

      // 'employees' holds the salary tab of the employee details page.
      await invalidate(queryClient, 'salary', 'employees', 'dashboard');
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t('errors.generic'));
    },
  });

  const sending = useRef(false);
  sending.current = bulkMutation.isPending;
  const closeBulk = useCallback(() => {
    if (!sending.current) setBulkAction(null);
  }, []);

  const meta = result.data?.meta as SalaryMeta | undefined;
  const summary = meta?.summary;
  // The big number is one month: the chosen month, or the last month of the range.
  const monthCaption = !summary
    ? t('salary.thisMonth')
    : summary.month.month === currentMonthIST()
      ? t('salary.thisMonth')
      : formatMonth(summary.month.month);

  const columns = useMemo(
    () => [
      {
        key: 'employee',
        header: t('salary.employee'),
        render: (row: SalaryDto) => (
          <div>
            {row.employee.name}
            <div className="text-xs text-muted">
              {formatEmployeeCode(row.employee.employeeCode)}
            </div>
          </div>
        ),
      },
      {
        key: 'month',
        header: t('salary.month'),
        render: (row: SalaryDto) =>
          formatMonth(row.periodMonth),
      },
      {
        key: 'amount',
        header: t('common.amount'),
        align: 'right' as const,
        render: (row: SalaryDto) => (
          <Money paise={row.amountPaise} />
        ),
      },
      {
        key: 'paid',
        header: t('salary.paid'),
        align: 'right' as const,
        render: (row: SalaryDto) => (
          <Money paise={row.paidAmountPaise} />
        ),
      },
      {
        key: 'pending',
        header: t('salary.pending'),
        align: 'right' as const,
        render: (row: SalaryDto) => (
          <Money paise={row.pendingPaise} />
        ),
      },
      {
        key: 'credited',
        header: t('salary.credited'),
        render: (row: SalaryDto) => (
          <DateText value={row.creditedDate} />
        ),
      },
      {
        key: 'status',
        header: t('common.status'),
        render: (row: SalaryDto) => (
          <StatusBadge
            kind="salary"
            status={row.status}
          />
        ),
      },
    ],
    [t],
  );

  return (
    <div className={selecting ? 'space-y-5 pb-52' : 'space-y-5'}>
      <PageHeader fab
        title={t('salary.title')}
        actions={
          fixedTab || selecting ? undefined : advanceTab ? (
            <Button onClick={() => setEditing(null)}>
              {t('advance.give')}
            </Button>
          ) : (
            <Button
              onClick={() => navigate('/admin/salary/new')}
            >
              {t('salary.add')}
            </Button>
          )
        }
      />

      <Tabs
        tabs={[
          { key: 'salary', label: t('advance.tabSalary') },
          { key: 'advance', label: t('advance.tab') },
          { key: 'fixed', label: t('salary.fixedTab') },
        ]}
        value={advanceTab ? 'advance' : fixedTab ? 'fixed' : 'salary'}
        onChange={(tab) => {
          setSelectMode(false);
          selection.clear();
          setParams({ tab });
        }}
      />

      {salaryTab && <SummaryStrip
        items={[
          {
            label: `${t('salary.total')} · ${monthCaption}`,
            value: <Money paise={summary?.month.totalPaise ?? 0} />,
            sub: (
              <>
                {t('salary.overall')}:{' '}
                <Money paise={summary?.overall.totalPaise ?? 0} tone="muted" />
              </>
            ),
          },
          {
            label: `${t('salary.paid')} · ${monthCaption}`,
            value: <Money paise={summary?.month.paidPaise ?? 0} />,
            sub: (
              <>
                {t('salary.overall')}:{' '}
                <Money paise={summary?.overall.paidPaise ?? 0} tone="muted" />
              </>
            ),
            tone: 'ok',
          },
          {
            label: `${t('salary.pending')} · ${monthCaption}`,
            value: <Money paise={summary?.month.pendingPaise ?? 0} />,
            sub: (
              <>
                {t('salary.overall')}:{' '}
                <Money paise={summary?.overall.pendingPaise ?? 0} tone="muted" />
              </>
            ),
            tone: 'warn',
          },
        ]}
      />}

      {fixedTab ? <FixedSalaryList /> : (<>
      <MobileFilters active={Boolean(params.q || params.employeeId || params.status || params.fromMonth || params.toMonth)}>
      <section className="grid grid-cols-1 gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-2 lg:grid-cols-3">
        <TextInput
          value={params.q}
          onChange={(event) =>
            setParams({ q: event.target.value })
          }
          placeholder={t('common.search')}
        />

        <SearchSelect<EmployeeLookup>
          value={params.employeeId || null}
          onChange={(employeeId) =>
            setParams({ employeeId: employeeId ?? '' })
          }
          items={employees.data ?? []}
          getId={(employee) => employee.id}
          getLabel={(employee) => employee.name}
          getSublabel={(employee) =>
            formatEmployeeCode(employee.employeeCode)
          }
          placeholder={t('salary.employee')}
          emptyText={t('salary.noResults')}
        />

        {salaryTab && <Select
          value={params.status}
          onChange={(status) => setParams({ status })}
          placeholder={t('salary.allStatuses')}
          options={[
            'PENDING',
            'PAID',
            'PARTIALLY_PAID',
            'CANCELLED',
          ].map((value) => ({
            value,
            label: t(`status.${value}`),
          }))}
        />}

        <MonthInput
          hint={t('picker.fromMonth')}
          max={params.toMonth || undefined}
          value={params.fromMonth}
          onChange={(fromMonth) =>
            setParams({ fromMonth })
          }
          aria-label={t('common.from')}
        />

        <MonthInput
          hint={t('picker.toMonth')}
          min={params.fromMonth || undefined}
          value={params.toMonth}
          onChange={(toMonth) =>
            setParams({ toMonth })
          }
          aria-label={t('common.to')}
        />

        {salaryTab && <Select
          value={params.sort}
          onChange={(sort) => setParams({ sort })}
          options={[
            {
              value: 'periodMonth:desc',
              label: t('salary.sortLatest'),
            },
            {
              value: 'periodMonth:asc',
              label: t('salary.sortOldest'),
            },
            {
              value: 'amountPaise:desc',
              label: t('salary.sortHighest'),
            },
          ]}
        />}
      </section>
      </MobileFilters>

      {advanceTab ? (
        <AdvanceList
          filters={sharedFilters}
          page={Number(params.page)}
          onPageChange={(page) => setParams({ page: String(page) })}
          onEdit={setEditing}
        />
      ) : (
      <>
      <MonthlyTotals filters={sharedFilters} />

      <div className="flex justify-end">
        <Button
          variant="secondary"
          onClick={() => {
            setSelectMode((value) => !value);
            selection.clear();
          }}
        >
          {selectMode ? t('common.cancel') : t('salary.select')}
        </Button>
      </div>

      <ResponsiveList
        selectable={selecting}
        selectedKeys={selection.selectedIds}
        onToggle={(id, checked) => selection.toggle(id, checked)}
        onToggleAll={(checked) => {
          if (checked) selection.selectAll(pageIds);
          else selection.clear();
        }}
        isSelectable={(row) => !stale && isOpen(row)}
        rows={rows}
        getKey={(row) => row.id}
        columns={columns}
        onRowClick={(row) =>
          navigate(`/admin/salary/${row.id}`)
        }
        loading={result.isLoading}
        error={result.error}
        onRetry={() => void result.refetch()}
        empty={{ title: t('salary.empty') }}
        renderCard={(row) => (
          <div
            className={`space-y-2 ${
              row.status === 'CANCELLED'
                ? 'opacity-60'
                : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <strong>{row.employee.name}</strong>
              <StatusBadge
                kind="salary"
                status={row.status}
              />
            </div>

            <div className="text-xs text-muted">
              {formatEmployeeCode(row.employee.employeeCode)} ·{' '}
              {formatMonth(row.periodMonth)}
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                {t('salary.total')}
                <Money paise={row.amountPaise} />
              </div>

              <div>
                {t('salary.paid')}
                <Money paise={row.paidAmountPaise} />
              </div>

              <div>
                {t('salary.pending')}
                <Money paise={row.pendingPaise} />
              </div>
            </div>

            <DateText value={row.creditedDate} />
          </div>
        )}
      />

      <Pagination
        page={Number(params.page)}
        pageSize={PAGE_SIZE}
        total={meta?.total ?? 0}
        onChange={(page) =>
          setParams({ page: String(page) })
        }
      />
      </>
      )}
      </>)}

      {selecting && (
        <BulkActionBar
          count={selection.count}
          onClear={selection.clear}
          onSelectAll={
            pageIds.length > 0 ? () => selection.selectAll(pageIds) : undefined
          }
          allSelected={selection.headerState(pageIds) === 'all'}
        >
          {open.isError ? (
            <Button variant="ghost" onClick={() => void open.refetch()}>
              {t('salary.matchingRetry')}
            </Button>
          ) : (
            (open.isPending || !allMatchingSelected) && (
              <Button
                variant="ghost"
                disabled={open.isPending || stale}
                onClick={() => selection.selectAll(matching.map((row) => row.id))}
              >
                {open.isPending
                  ? t('salary.matchingLoading')
                  : t('salary.selectMatching', { n: matching.length })}
              </Button>
            )
          )}

          {(
            [
              ['PAID', 'primary', 'salary.markPaid'],
              ['PENDING', 'secondary', 'salary.markPending'],
              ['CANCEL', 'danger', 'salary.bulkCancel'],
            ] as const
          ).map(([action, variant, label]) => (
            <Button
              key={action}
              variant={variant}
              disabled={
                eligibleFor(action, selectedRows).length === 0 ||
                bulkMutation.isPending
              }
              onClick={() => {
                setProcessed(0);
                setBulkAction(action);
              }}
            >
              {t(label)}
            </Button>
          ))}
        </BulkActionBar>
      )}

      <SalaryBulkDialog
        action={bulkAction}
        count={bulkRows.length}
        skipped={bulkAction ? selectedRows.length - bulkRows.length : 0}
        amountPaise={bulkAction ? actionAmount(bulkAction, bulkRows) : 0}
        loading={bulkMutation.isPending}
        processed={processed}
        onClose={closeBulk}
        onSubmit={(values) => {
          if (!bulkAction) return;

          setSentNames(
            new Map(
              bulkRows.map((row) => [
                row.id,
                `${row.employee.name} · ${formatMonth(row.periodMonth)}`,
              ]),
            ),
          );
          bulkMutation.mutate({
            action: bulkAction,
            ids: bulkRows.map((row) => row.id),
            ...values,
          });
        }}
      />

      <BulkResultDialog
        failures={failures}
        title={t('salary.bulkFailed')}
        getLabel={(id) => sentNames.get(id) ?? id}
        onClose={() => setFailures([])}
      />

      {editing !== undefined && (
        <AdvanceDialog
          advance={editing}
          employees={employees.data ?? []}
          employeesLoading={employees.isLoading}
          onClose={() => setEditing(undefined)}
        />
      )}
    </div>
  );
}
