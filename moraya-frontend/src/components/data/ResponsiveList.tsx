import type { KeyboardEvent, ReactNode, SyntheticEvent } from 'react';
import { useT } from '../../i18n';
import { cn } from '../../lib/cn';
import { headerState } from '../../lib/selection';
import { Checkbox } from '../ui/fields/Checkbox';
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
  /** Turns on a checkbox column (table) and a corner checkbox (cards). */
  selectable?: boolean;
  selectedKeys?: readonly string[];
  onToggle?: (key: string, checked: boolean) => void;
  /** The header checkbox. `checked` is true when it should select every
   *  selectable row of this page, false when it should clear them. */
  onToggleAll?: (checked: boolean) => void;
  /** Rows that return false cannot be ticked. Default: every row can. */
  isSelectable?: (row: T) => boolean;
}

// Width of the checkbox column, counted in the table's smallest width.
const SELECT_COLUMN_WIDTH = 48;

// A click or key press on a checkbox must not open the row.
const stopRow = (event: SyntheticEvent) => event.stopPropagation();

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
  selectable = false,
  selectedKeys = [],
  onToggle,
  onToggleAll,
  isSelectable,
}: ResponsiveListProps<T>) {
  const { t } = useT();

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

  const canSelect = (row: T) => !isSelectable || isSelectable(row);

  const selectableKeys = selectable
    ? rows.filter(canSelect).map(getKey)
    : [];

  const header = headerState(selectableKeys, selectedKeys);

  function renderCheckbox(row: T) {
    const key = getKey(row);
    const enabled = canSelect(row);

    return (
      <div onClick={stopRow} onKeyDown={stopRow}>
        <Checkbox
          checked={enabled && selectedKeys.includes(key)}
          disabled={!enabled}
          onChange={(checked) => onToggle?.(key, checked)}
          label=""
          ariaLabel={t('bulk.selectRow')}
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
            minWidth:
              columns.reduce(
                (sum, column) => sum + (column.minWidth ?? 110),
                0,
              ) + (selectable ? SELECT_COLUMN_WIDTH : 0),
          }}
        >
          <thead className="bg-page">
            <tr className="border-b border-line">
              {selectable && (
                <th
                  scope="col"
                  className="w-12 px-4 py-3 align-middle"
                >
                  <Checkbox
                    checked={header === 'all'}
                    indeterminate={header === 'some'}
                    disabled={selectableKeys.length === 0}
                    onChange={(checked) => onToggleAll?.(checked)}
                    label=""
                    ariaLabel={t('bulk.selectAllRows')}
                  />
                </th>
              )}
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
                {selectable && (
                  <td className="w-12 px-4 py-3 align-middle">
                    {renderCheckbox(row)}
                  </td>
                )}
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
              'relative min-w-0 rounded-xl border border-line bg-surface p-3.5',
              selectable && 'pr-12',
              onRowClick &&
                'press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            )}
          >
            {selectable && (
              <div className="absolute right-2 top-2">
                {renderCheckbox(row)}
              </div>
            )}
            {renderCard(row)}
          </div>
        ))}
      </div>
    </div>
  );
}