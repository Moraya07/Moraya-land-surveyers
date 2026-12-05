import type { HTMLAttributes } from 'react';
import { formatDate, formatDateTime } from '../../lib/format';
import { cn } from '../../lib/cn';

export interface DateTextProps extends HTMLAttributes<HTMLTimeElement> {
  value: string | null | undefined;
  withTime?: boolean;
}

export function DateText({
  value,
  withTime = false,
  className,
  ...props
}: DateTextProps) {
  if (!value) {
    return (
      <span className={cn('text-muted', className)} aria-label="Not available">
        —
      </span>
    );
  }

  const formatted = withTime ? formatDateTime(value) : formatDate(value);

  return (
    <time
      dateTime={value}
      className={cn('tabular', className)}
      {...props}
    >
      {formatted}
    </time>
  );
}
