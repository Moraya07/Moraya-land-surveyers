import type { HTMLAttributes } from 'react';
import { useT } from '../../i18n';
import { cn } from '../../lib/cn';

export type StatusKind =
  | 'verification'
  | 'income'
  | 'salary'
  | 'invoice'
  | 'employee'
  | 'site'
  | 'payment'
  | 'role';

interface StatusBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  kind: StatusKind;
  status: string;
}

type StatusTone = 'ok' | 'warn' | 'info' | 'bad' | 'neutral';

function getStatusTone(status: string): StatusTone {
  const value = status.toUpperCase();

  if (['VERIFIED', 'PAID', 'RECEIVED', 'ACTIVE', 'ISSUED'].includes(value)) {
    return 'ok';
  }

  if (
    value === 'PENDING_VERIFICATION' ||
    value === 'PENDING' ||
    value.startsWith('PARTIALLY_') ||
    value === 'DRAFT' ||
    value === 'INACTIVE'
  ) {
    return 'warn';
  }

  if (value === 'CHANGES_REQUESTED') {
    return 'info';
  }

  if (['REJECTED', 'CANCELLED', 'REVOKED'].includes(value)) {
    return 'bad';
  }

  if (value === 'COMPLETED') {
    return 'neutral';
  }

  return 'neutral';
}

const toneClasses: Record<StatusTone, string> = {
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  info: 'bg-info-soft text-info',
  bad: 'bg-bad-soft text-bad',
  neutral: 'bg-neutral-soft text-muted',
};

export function StatusBadge({
  kind,
  status,
  className,
  ...props
}: StatusBadgeProps) {
  const { t } = useT();
  const translationKey =
    kind === 'role' ? `role.${status}` : `status.${status}`;

  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center rounded-full px-2.5 py-1 text-xs font-medium leading-4',
        toneClasses[getStatusTone(status)],
        className,
      )}
      {...props}
    >
      <span className="truncate">{t(translationKey)}</span>
    </span>
  );
}