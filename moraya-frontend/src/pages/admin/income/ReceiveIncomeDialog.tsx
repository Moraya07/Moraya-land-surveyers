import { useEffect, useState } from 'react';

import { Money } from '../../../components/data/Money';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { FormField } from '../../../components/ui/fields/FormField';
import { Textarea } from '../../../components/ui/fields/Textarea';
import { useT } from '../../../i18n';
import { todayISO } from '../../../lib/format';

export interface ReceiveIncomeDialogProps {
  open: boolean;
  /** How many records will be marked received. */
  count: number;
  /** What is still to be received on them. */
  amountPaise: number;
  loading: boolean;
  /** Records sent so far, while the chunks are going. */
  processed: number;
  onSubmit: (values: { incomeDate: string; reason: string }) => void;
  /** Must keep the same identity between renders (the Dialog depends on it). */
  onClose: () => void;
}

export function ReceiveIncomeDialog({
  open,
  count,
  amountPaise,
  loading,
  processed,
  onSubmit,
  onClose,
}: ReceiveIncomeDialogProps) {
  const { t } = useT();
  const [incomeDate, setIncomeDate] = useState(todayISO);
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) {
      setIncomeDate(todayISO());
      setReason('');
    }
  }, [open]);

  const trimmed = reason.trim();
  const valid =
    count > 0 &&
    Boolean(incomeDate) &&
    incomeDate <= todayISO() &&
    trimmed.length >= 5 &&
    trimmed.length <= 300;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('income.receiveTitle')}
      size="sm"
      footer={
        <>
          <Button type="button" variant="secondary" disabled={loading} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            disabled={!valid || loading}
            loading={loading}
            onClick={() => onSubmit({ incomeDate, reason: trimmed })}
          >
            {t('income.markReceived')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <dl className="grid grid-cols-2 gap-3 rounded-lg border border-line p-3 text-sm">
          <div>
            <dt className="text-xs text-muted">{t('income.receiveRecords')}</dt>
            <dd className="tabular font-semibold text-ink">{count}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{t('income.receiveAmount')}</dt>
            <dd>
              <Money paise={amountPaise} strong />
            </dd>
          </div>
        </dl>

        <FormField label={t('income.receiveDate')} htmlFor="receive-date">
          <DateInput
            id="receive-date"
            required
            value={incomeDate}
            onChange={setIncomeDate}
            max={todayISO()}
            disabled={loading}
          />
          <p className="text-xs text-muted">{t('income.receiveDateNote')}</p>
        </FormField>

        <FormField label={t('income.receiveReason')} htmlFor="receive-reason">
          <Textarea
            id="receive-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={300}
            rows={3}
            showCount
            disabled={loading}
          />
          <p className="mt-1 text-xs text-muted">{t('validation.minLength', { n: 5 })}</p>
        </FormField>

        {loading && (
          <p className="text-sm text-muted" role="status">
            {t('income.receiveProgress', { done: processed, total: count })}
          </p>
        )}
      </div>
    </Dialog>
  );
}
