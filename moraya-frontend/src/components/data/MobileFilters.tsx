import { useState, type ReactNode } from 'react';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { useT } from '../../i18n';
import { cn } from '../../lib/cn';

/**
 * Below `lg`, folds an inline filter panel behind a single "Filters" row so
 * the list is visible first. On desktop the panel renders as before.
 */
export function MobileFilters({
  active = false,
  children,
}: {
  active?: boolean;
  children: ReactNode;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);

  return (
    <div className="min-w-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="press touch flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 text-left text-sm font-medium text-ink lg:hidden"
      >
        <SlidersHorizontal size={18} aria-hidden="true" />
        <span className="flex-1">{t('common.filters')}</span>
        {active && <span className="h-2 w-2 rounded-full bg-primary" />}
        <ChevronDown
          size={18}
          aria-hidden="true"
          className={cn('text-muted transition-transform', open && 'rotate-180')}
        />
      </button>

      <div className={cn(open ? 'max-lg:mt-2' : 'max-lg:hidden')}>
        {children}
      </div>
    </div>
  );
}
