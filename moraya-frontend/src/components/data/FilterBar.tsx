import { useState, type ReactNode } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { useT } from '../../i18n';
import { cn } from '../../lib/cn';
import { Button } from '../ui/Button';
import { BottomSheet } from '../ui/BottomSheet';

export interface FilterSearch {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}

export interface FilterBarProps {
  search?: FilterSearch;
  children?: ReactNode;
  onClear?: () => void;
  hasActive?: boolean;
  className?: string;
}

export function FilterBar({
  search,
  children,
  onClear,
  hasActive = false,
  className,
}: FilterBarProps) {
  const { t } = useT();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filterContent = (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {children}
      {hasActive && onClear && (
        <Button type="button" variant="ghost" size="sm" onClick={onClear}>
          {t('common.clear')}
        </Button>
      )}
    </div>
  );

  return (
    <div className={cn('space-y-3', className)}>
      {search && (
        <label className="relative block w-full sm:max-w-sm">
          <Search
            size={17}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={search.value}
            onChange={(event) => search.onChange(event.target.value)}
            placeholder={search.placeholder}
            className="touch h-11 w-full rounded-md border border-line bg-surface pl-10 pr-3 text-sm text-ink outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-primary"
          />
        </label>
      )}

      <div className="hidden flex-wrap items-center gap-2 sm:flex">
        {filterContent}
      </div>

      <div className="flex items-center gap-2 sm:hidden">
        <Button
          type="button"
          variant="secondary"
          size="md"
          leftIcon={<SlidersHorizontal size={16} />}
          onClick={() => setFiltersOpen(true)}
        >
          {t('common.filters')}
          {hasActive && (
            <span className="ml-1 inline-block h-2 w-2 rounded-full bg-primary" />
          )}
        </Button>
        {hasActive && onClear && (
          <Button type="button" variant="ghost" size="sm" onClick={onClear}>
            {t('common.clear')}
          </Button>
        )}
      </div>

      <BottomSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={t('common.filters')}
      >
        <div className="flex flex-col gap-3">
          {children}
          {hasActive && onClear && (
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={() => {
                onClear();
                setFiltersOpen(false);
              }}
            >
              {t('common.clear')}
            </Button>
          )}
          <Button
            type="button"
            fullWidth
            onClick={() => setFiltersOpen(false)}
          >
            {t('common.confirm')}
          </Button>
        </div>
      </BottomSheet>
    </div>
  );
}