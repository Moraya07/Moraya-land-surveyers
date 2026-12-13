import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface SummaryItem {
  label: string;
  value: ReactNode;
  /** Small muted line under the value, for a second figure. */
  sub?: ReactNode;
  tone?: 'default' | 'ok' | 'warn' | 'bad' | 'muted';
}

export interface SummaryStripProps {
  items: SummaryItem[];
  className?: string;
}

const toneClasses = {
  default: 'text-ink',
  ok: 'text-ok',
  warn: 'text-warn',
  bad: 'text-bad',
  muted: 'text-muted',
} as const;

export function SummaryStrip({ items, className }: SummaryStripProps) {
  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-3 sm:flex sm:flex-wrap',
        className,
      )}
    >
      {items.map((item, index) => (
        <div
          key={`${item.label}-${index}`}
          className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-3"
        >
          <div className="text-xs font-medium text-muted">{item.label}</div>
          <div
            className={cn(
              'mt-1 break-words text-base font-semibold',
              toneClasses[item.tone ?? 'default'],
            )}
          >
            {item.value}
          </div>
          {item.sub != null && (
            <div className="mt-1 break-words text-xs font-normal text-muted">
              {item.sub}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}