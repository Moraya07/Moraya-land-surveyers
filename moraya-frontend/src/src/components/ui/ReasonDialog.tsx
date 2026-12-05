import { useEffect, useState } from 'react';
import { useT } from '../../i18n';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Textarea } from './fields/Textarea';

export interface ReasonDialogProps {
  open: boolean;
  title: string;
  message?: string;
  label: string;
  minLength: number;
  maxLength: number;
  confirmLabel: string;
  danger?: boolean;
  loading?: boolean;
  error?: string;
  onSubmit: (reason: string) => void;
  onClose: () => void;
}

export function ReasonDialog({
  open,
  title,
  message,
  label,
  minLength,
  maxLength,
  confirmLabel,
  danger = false,
  loading = false,
  error,
  onSubmit,
  onClose,
}: ReasonDialogProps) {
  const { t } = useT();
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) setReason('');
  }, [open]);

  const trimmedReason = reason.trim();
  const valid =
    trimmedReason.length >= minLength &&
    trimmedReason.length <= maxLength;

  function submit() {
    if (!valid || loading) return;
    onSubmit(trimmedReason);
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={onClose}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            variant={danger ? 'danger' : 'primary'}
            disabled={!valid || loading}
            loading={loading}
            onClick={submit}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {message && (
          <p className="text-sm leading-6 text-muted">{message}</p>
        )}

        <div>
          <label
            htmlFor="reason-dialog-input"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            {label}
          </label>
          <Textarea
            id="reason-dialog-input"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={maxLength}
            rows={4}
            placeholder={label}
            aria-invalid={!valid && reason.length > 0}
            aria-describedby="reason-dialog-counter"
          />
          <div
            id="reason-dialog-counter"
            className="mt-1 flex justify-between gap-2 text-xs text-muted"
          >
            <span>
              {t('validation.minLength', { n: minLength })}
            </span>
            <span className="tabular">
              {reason.length}/{maxLength}
            </span>
          </div>
          {reason.length > 0 && !valid && (
            <p className="mt-1 text-xs text-bad" role="alert">
              {trimmedReason.length < minLength
                ? t('validation.minLength', { n: minLength })
                : t('validation.maxLength', { n: maxLength })}
            </p>
          )}
        </div>

        {error && (
          <p className="text-sm text-bad" role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}