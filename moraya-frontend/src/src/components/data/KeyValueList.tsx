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
        'grid grid-cols-1 gap-x-6 gap-y-4 max-sm:gap-y-0 max-sm:divide-y max-sm:divide-line',
        columns === 2 && 'sm:grid-cols-2',
        className,
      )}
    >
      {visibleItems.map((item, index) => (
        <div key={`${item.label}-${index}`} className="min-w-0 max-sm:flex max-sm:items-start max-sm:justify-between max-sm:gap-4 max-sm:py-3 max-sm:first:pt-0 max-sm:last:pb-0">
          <dt className="mb-1 text-xs font-medium text-muted max-sm:mb-0 max-sm:shrink-0 max-sm:max-w-[45%] max-sm:text-sm max-sm:font-normal">
            {item.label}
          </dt>
          <dd className="min-w-0 break-words text-sm text-ink max-sm:text-right max-sm:font-medium">
            {isEmptyValue(item.value) ? '—' : item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}