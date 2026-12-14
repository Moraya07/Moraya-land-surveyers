import type { ReactNode } from 'react';
import { useT } from '../../i18n';
import { Button } from '../ui/Button';

export interface BulkActionBarProps {
  /** How many rows are selected. */
  count: number;
  /** Shows "Select all" while not everything is selected. */
  onSelectAll?: () => void;
  /** True when every selectable row is already selected. */
  allSelected?: boolean;
  onClear: () => void;
  /** Text for Select all. Default: "Select all". */
  selectAllLabel?: string;
  /** The action buttons of the page. */
  children: ReactNode;
}

/**
 * The bar fixed to the bottom of a list while rows are selected. On a phone it
 * sits above the bottom tabs; on a desktop it sits at the very bottom.
 */
export function BulkActionBar({
  count,
  onSelectAll,
  allSelected = false,
  onClear,
  selectAllLabel,
  children,
}: BulkActionBarProps) {
  const { t } = useT();

  return (
    <div className="fixed inset-x-0 bottom-[calc(var(--tabbar-h)+var(--safe-bottom))] z-30 lg:left-[var(--sidebar-w)] border-t border-line bg-surface/95 p-3 shadow-lg backdrop-blur-xl lg:bottom-0 lg:pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <p className="text-sm font-medium text-ink">
            {t('bulk.selected', { n: count })}
          </p>

          {onSelectAll && !allSelected && (
            <Button variant="ghost" size="sm" onClick={onSelectAll}>
              {selectAllLabel ?? t('bulk.selectAll')}
            </Button>
          )}

          {count > 0 && (
            <Button variant="ghost" size="sm" onClick={onClear}>
              {t('bulk.clear')}
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">{children}</div>
      </div>
    </div>
  );
}
