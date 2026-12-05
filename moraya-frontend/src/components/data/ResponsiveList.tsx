import type { KeyboardEvent, ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { EmptyState, ErrorState, SkeletonCards, SkeletonRows } from './States';

export interface ResponsiveColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  align?: 'left' | 'right';
  className?: string;
  /** Let long text wrap. By default a cell stays on one line. */
  wrap?: boolean;
  /** Smallest width of this column in px. Default 110. */
  minWidth?: number;
}

export interface ResponsiveListProps<T> {
  rows: T[];
  getKey: (row: T) => string;
  columns: ResponsiveColumn<T>[];
  renderCard: (row: T) => ReactNode;
  onRowClick?: (row: T) => void;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  empty: {
    title: string;
    description?: string;
    action?: ReactNode;
  };
  className?: string;
}

function handleRowKeyDown<T>(
  event: KeyboardEvent<HTMLTableRowElement>,
  row: T,
  onRowClick: ((row: T) => void) | undefined,
) {
  if (!onRowClick) return;

  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    onRowClick(row);
  }
}

export function ResponsiveList<T>({
  rows,
  getKey,
  columns,
  renderCard,
  onRowClick,
  loading = false,
  error,
  onRetry,
  empty,
  className,
}: ResponsiveListProps<T>) {
  if (loading) {
    return (
      <div className={className}>
        <div className="hidden lg:block">
          <SkeletonRows />
        </div>
        <div className="lg:hidden">
          <SkeletonCards />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={className}>
        <ErrorState error={error} onRetry={onRetry} />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className={className}>
        <EmptyState
          title={empty.title}
          description={empty.description}
          action={empty.action}
        />
      </div>
    );
  }

  return (
    <div className={cn('min-w-0', className)}>
      <div className="hidden overflow-x-auto rounded-lg border border-line bg-surface lg:block">
        <table
          className="w-full border-collapse text-left text-sm"
          style={{
            // Columns keep their width; a narrow screen scrolls sideways.
            minWidth: columns.reduce(
              (sum, column) => sum + (column.minWidth ?? 110),
              0,
            ),
          }}
        >
          <thead className="bg-page">
            <tr className="border-b border-line">
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={cn(
                    'whitespace-nowrap px-4 py-3 align-middle text-xs font-semibold text-muted',
                    column.align === 'right' && 'text-right',
                    column.className,
                  )}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {rows.map((row) => (
              <tr
                key={getKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={(event) =>
                  handleRowKeyDown(event, row, onRowClick)
                }
                tabIndex={onRowClick ? 0 : undefined}
                className={cn(
                  'border-b border-line last:border-b-0',
                  onRowClick &&
                    'cursor-pointer hover:bg-neutral-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
                )}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    style={
                      column.minWidth
                        ? { minWidth: column.minWidth }
                        : undefined
                    }
                    className={cn(
                      'px-4 py-3 align-middle text-ink',
                      !column.wrap && 'whitespace-nowrap',
                      column.align === 'right' && 'text-right tabular',
                      column.className,
                    )}
                  >
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-2 lg:hidden">
        {rows.map((row) => (
          <div
            key={getKey(row)}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            onKeyDown={(event) => {
              if (
                onRowClick &&
                (event.key === 'Enter' || event.key === ' ')
              ) {
                event.preventDefault();
                onRowClick(row);
              }
            }}
            tabIndex={onRowClick ? 0 : undefined}
            className={cn(
              'min-w-0 rounded-xl border border-line bg-surface p-3.5',
              onRowClick &&
                'press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            )}
          >
            {renderCard(row)}
          </div>
        ))}
      </div>
    </div>
  );
}