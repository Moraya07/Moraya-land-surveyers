import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface KeyValueItem {
  label: string;
  value: ReactNode;
  hidden?: boolean;
}

export interface KeyValueListProps {
  items: KeyValueItem[];
  columns?: 1 | 2;
  className?: string;
}

function isEmptyValue(value: ReactNode): boolean {
  return (
    value === null ||
    value === undefined ||
    value === '' ||
    (typeof value === 'string' && value.trim() === '')
  );
}

export function KeyValueList({
  items,
  columns = 2,
  className,
}: KeyValueListProps) {
  const visibleItems = items.filter((item) => !item.hidden);

  return (
    <dl
      className={cn(
        'grid grid-cols-1 gap-x-6 gap-y-4',
        columns === 2 && 'sm:grid-cols-2',
        className,
      )}
    >
      {visibleItems.map((item, index) => (
        <div key={`${item.label}-${index}`} className="min-w-0">
          <dt className="mb-1 text-xs font-medium text-muted">
            {item.label}
          </dt>
          <dd className="break-words text-sm text-ink">
            {isEmptyValue(item.value) ? '—' : item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}