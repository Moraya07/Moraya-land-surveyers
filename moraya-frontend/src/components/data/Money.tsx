import type { HTMLAttributes } from 'react';
import { formatMoney } from '../../lib/format';
import { cn } from '../../lib/cn';

export interface MoneyProps extends HTMLAttributes<HTMLSpanElement> {
  paise: number | null | undefined;
  tone?: 'default' | 'ok' | 'bad' | 'muted';
  strong?: boolean;
}

const toneClasses = {
  default: 'text-ink',
  ok: 'text-ok',
  bad: 'text-bad',
  muted: 'text-muted',
} as const;

export function Money({
  paise,
  tone = 'default',
  strong = false,
  className,
  ...props
}: MoneyProps) {
  return (
    <span
      className={cn(
        'tabular whitespace-nowrap',
        toneClasses[tone],
        strong && 'font-semibold',
        className,
      )}
      {...props}
    >
      {paise == null ? '—' : formatMoney(paise)}
    </span>
  );
}