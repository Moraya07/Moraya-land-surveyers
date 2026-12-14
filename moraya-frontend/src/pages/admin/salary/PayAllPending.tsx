import { useCallback, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../../../api/client';
import { invalidate } from '../../../api/invalidate';
import type { SalaryDto } from '../../../api/types';
import { BulkResultDialog } from '../../../components/data/BulkResultDialog';
import { Button } from '../../../components/ui/Button';
import { useToast } from '../../../components/ui/Toast';
import { useT } from '../../../i18n';
import { runInChunks, type BulkResult } from '../../../lib/bulk';
import { formatMonth } from '../../../lib/format';
import {
  SALARY_FETCH_SIZE,
  actionAmount,
  collectPayable,
} from '../../../lib/salaryBulk';
import { SalaryBulkDialog } from './SalaryBulkDialog';

/**
 * "Pay all pending months" for one employee. It reads every pending and partly
 * paid salary record of the employee, then marks them all paid through the
 * same route as the Salary page (POST /salary/bulk-mark-paid), so the rules,
 * the date check and the audit entries are the same.
 */
export function PayAllPending({ employeeId }: { employeeId: string }) {
  const { t } = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [processed, setProcessed] = useState(0);
  const [failures, setFailures] = useState<BulkResult['failed']>([]);
  // Names kept from the moment of sending: the list reloads afterwards.
  const [sentNames, setSentNames] = useState(new Map<string, string>());

  // Every record that can still be paid, oldest month first.
  const payable = useQuery({
    queryKey: ['salary', 'payable', employeeId],
    queryFn: () =>
      collectPayable((status, page) =>
        api.getList<SalaryDto>('/salary', {
          employeeId,
          status,
          page,
          pageSize: SALARY_FETCH_SIZE,
        }),
      ),
  });

  const rows = payable.data ?? [];

  const mutation = useMutation({
    mutationFn: (input: { ids: string[]; creditedDate: string; reason: string }) =>
      // Sent in chunks of the batch size, one after another.
      runInChunks(
        input.ids,
        (ids) =>
          api.post<BulkResult>('/salary/bulk-mark-paid', {
            ids,
            creditedDate: input.creditedDate,
            ...(input.reason ? { reason: input.reason } : {}),
          }),
        { onProgress: setProcessed },
      ),
    onSuccess: async (outcome) => {
      setOpen(false);

      const counts = { done: outcome.done.length, failed: outcome.failed.length };

      if (counts.failed > 0) toast.error(t('salary.bulkResult', counts));
      else toast.success(t('salary.bulkResult', counts));

      setFailures(outcome.failed);

      // 'employees' holds the salary tab of the employee details page.
      await invalidate(queryClient, 'salary', 'employees', 'dashboard');
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t('errors.generic'));
    },
  });

  const sending = useRef(false);
  sending.current = mutation.isPending;
  const close = useCallback(() => {
    if (!sending.current) setOpen(false);
  }, []);

  if (payable.isPending || payable.isError || rows.length === 0) return null;

  return (
    <>
      <Button type="button" size="sm" onClick={() => setOpen(true)}>
        {t('salary.payAllPending', { n: rows.length })}
      </Button>

      <SalaryBulkDialog
        action={open ? 'PAID' : null}
        count={rows.length}
        skipped={0}
        amountPaise={actionAmount('PAID', rows)}
        loading={mutation.isPending}
        processed={processed}
        onClose={close}
        onSubmit={(values) => {
          setSentNames(
            new Map(rows.map((row) => [row.id, formatMonth(row.periodMonth)])),
          );
          mutation.mutate({ ids: rows.map((row) => row.id), ...values });
        }}
      />

      <BulkResultDialog
        failures={failures}
        title={t('salary.bulkFailed')}
        getLabel={(id) => sentNames.get(id) ?? id}
        onClose={() => setFailures([])}
      />
    </>
  );
}
