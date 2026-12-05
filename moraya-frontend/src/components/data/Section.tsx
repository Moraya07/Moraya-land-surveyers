import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface SectionProps {
  title?: string;
  actions?: ReactNode;
  children: ReactNode;
  flush?: boolean;
  className?: string;
}

export function Section({
  title,
  actions,
  children,
  flush = false,
  className,
}: SectionProps) {
  return (
    <section
      className={cn(
        'min-w-0 overflow-hidden rounded-lg border border-line bg-surface',
        !flush && 'p-4',
        className,
      )}
    >
      {(title || actions) && (
        <div
          className={cn(
            'flex flex-wrap items-center justify-between gap-3',
            !flush && 'mb-4',
            flush && 'border-b border-line px-4 py-3',
          )}
        >
          {title && (
            <h2 className="text-base font-semibold text-ink">{title}</h2>
          )}
          {actions && (
            <div className="flex flex-wrap items-center gap-2">{actions}</div>
          )}
        </div>
      )}
      {children}
    </section>
  );
}