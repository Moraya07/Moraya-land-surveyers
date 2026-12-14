import { useEffect, useState } from 'react';

import { Money } from '../../../components/data/Money';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { FormField } from '../../../components/ui/fields/FormField';
import { Textarea } from '../../../components/ui/fields/Textarea';
import { useT } from '../../../i18n';
import { todayISO } from '../../../lib/format';
import type { SalaryBulkAction } from '../../../lib/salaryBulk';

const TEXT = {
  PAID: {
    title: 'salary.markPaidTitle',
    confirm: 'salary.markPaid',
    amount: 'salary.markPaidAmount',
    note: null,
  },
  PENDING: {
    title: 'salary.markPendingTitle',
    confirm: 'salary.markPending',
    amount: 'salary.markPendingAmount',
    note: 'salary.markPendingNote',
  },
  CANCEL: {
    title: 'salary.bulkCancelTitle',
    confirm: 'salary.bulkCancel',
    amount: 'salary.bulkCancelAmount',
    note: 'salary.bulkCancelNote',
  },
} as const;

export interface SalaryBulkDialogProps {
  /** null = closed. */
  action: SalaryBulkAction | null;
  /** How many records will change. */
  count: number;
  /** Selected records this action cannot change. */
  skipped: number;
  /** The money the action touches (see actionAmount). */
  amountPaise: number;
  loading: boolean;
  /** Records sent so far, while the chunks are going. */
  processed: number;
  onSubmit: (values: { creditedDate: string; reason: string }) => void;
  /** Must keep the same identity between renders (the Dialog depends on it). */
  onClose: () => void;
}

export function SalaryBulkDialog({
  action,
  count,
  skipped,
  amountPaise,
  loading,
  processed,
  onSubmit,
  onClose,
}: SalaryBulkDialogProps) {
  const { t } = useT();
  const [creditedDate, setCreditedDate] = useState(todayISO);
  const [reason, setReason] = useState('');
  const open = action !== null;
  const text = TEXT[action ?? 'PAID'];
  const needsDate = action === 'PAID';
  // Only a cancel needs a reason; marking paid or back to pending does not.
  const needsReason = action === 'CANCEL';

  useEffect(() => {
    if (open) {
      setCreditedDate(todayISO());
      setReason('');
    }
  }, [open]);

  const trimmed = reason.trim();
  const valid =
    count > 0 &&
    (!needsDate || (Boolean(creditedDate) && creditedDate <= todayISO())) &&
    (!needsReason || (trimmed.length >= 5 && trimmed.length <= 300));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t(text.title)}
      size="sm"
      footer={
        <>
          <Button type="button" variant="secondary" disabled={loading} onClick={onClose}>
            {t('salary.bulkClose')}
          </Button>
          <Button
            type="button"
            variant={action === 'CANCEL' ? 'danger' : 'primary'}
            disabled={!valid || loading}
            loading={loading}
            onClick={() => onSubmit({ creditedDate, reason: trimmed })}
          >
            {t(text.confirm)}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <dl className="grid grid-cols-2 gap-3 rounded-lg border border-line p-3 text-sm">
          <div>
            <dt className="text-xs text-muted">{t('salary.markPaidRecords')}</dt>
            <dd className="tabular font-semibold text-ink">{count}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{t(text.amount)}</dt>
            <dd>
              <Money paise={amountPaise} strong />
            </dd>
          </div>
        </dl>

        {skipped > 0 && (
          <p className="text-sm text-muted">{t('salary.bulkSkipped', { n: skipped })}</p>
        )}

        {text.note && <p className="text-sm text-muted">{t(text.note)}</p>}

        {needsDate && (
          <FormField label={t('salary.credited')} htmlFor="mark-paid-date">
            <DateInput
              id="mark-paid-date"
              required
              value={creditedDate}
              onChange={setCreditedDate}
              max={todayISO()}
              disabled={loading}
            />
          </FormField>
        )}

        {needsReason && (
          <FormField label={t('salary.markPaidReason')} htmlFor="mark-paid-reason">
            <Textarea
              id="mark-paid-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={300}
              rows={3}
              showCount
              disabled={loading}
            />
            <p className="mt-1 text-xs text-muted">{t('validation.minLength', { n: 5 })}</p>
          </FormField>
        )}

        {loading && (
          <p className="text-sm text-muted" role="status">
            {t('salary.markPaidProgress', { done: processed, total: count })}
          </p>
        )}
      </div>
    </Dialog>
  );
}
