import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { Check, ChevronDown, LoaderCircle, Search, X } from 'lucide-react';
import { useT } from '../../../i18n';
import { useDebounced } from '../../../lib/useDebounced';
import { cn } from '../../../lib/cn';
import { FloatingPanel } from './FloatingPanel';

export interface SearchSelectProps<T> {
  value: string | null;
  onChange: (id: string | null, item?: T) => void;
  items: T[];
  getId: (item: T) => string;
  getLabel: (item: T) => string;
  getSublabel?: (item: T) => string | undefined;
  loading?: boolean;
  onSearch?: (query: string) => void;
  placeholder: string;
  emptyText: string;
  clearable?: boolean;
  invalid?: boolean;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function SearchSelect<T>({
  value,
  onChange,
  items,
  getId,
  getLabel,
  getSublabel,
  loading = false,
  onSearch,
  placeholder,
  emptyText,
  clearable = false,
  invalid = false,
  disabled = false,
  id,
  className,
}: SearchSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const { t } = useT();

  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const debouncedSearch = useDebounced(search, 300);

  const selectedItem = useMemo(
    () => items.find((item) => getId(item) === value),
    [items, value, getId],
  );

  const selectedLabel = selectedItem
    ? getLabel(selectedItem)
    : '';

  const filteredItems = useMemo(() => {
    if (onSearch) {
      return items;
    }

    const query = search.trim().toLocaleLowerCase();

    if (!query) {
      return items;
    }

    return items.filter((item) => {
      const label = getLabel(item).toLocaleLowerCase();
      const sublabel = getSublabel?.(item)?.toLocaleLowerCase() ?? '';

      return label.includes(query) || sublabel.includes(query);
    });
  }, [items, search, onSearch, getLabel, getSublabel]);

  useEffect(() => {
    if (open) {
      // The panel is portaled and positioned in a layout effect, so focus
      // the search box once it is visible.
      const frame = window.requestAnimationFrame(() => {
        inputRef.current?.focus({ preventScroll: true });
      });

      return () => window.cancelAnimationFrame(frame);
    } else {
      setSearch('');
      setActiveIndex(0);
    }
  }, [open]);

  useEffect(() => {
    if (open && onSearch) {
      onSearch(debouncedSearch.trim());
    }
  }, [open, debouncedSearch, onSearch]);

  useEffect(() => {
    setActiveIndex(0);
  }, [search, filteredItems.length]);

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  const selectItem = useCallback(
    (item: T) => {
      onChange(getId(item), item);
      close();
    },
    [onChange, getId, close],
  );

  const clearSelection = useCallback(() => {
    onChange(null);
    setSearch('');
  }, [onChange]);

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();

      if (filteredItems.length > 0) {
        setActiveIndex((current) =>
          Math.min(current + 1, filteredItems.length - 1),
        );
      }

      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();

      if (filteredItems.length > 0) {
        setActiveIndex((current) => Math.max(current - 1, 0));
      }

      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();

      const item = filteredItems[activeIndex];

      if (item) {
        selectItem(item);
      }
    }
  }

  useEffect(() => {
    if (!open) {
      return;
    }

    optionRefs.current[activeIndex]?.scrollIntoView({
      block: 'nearest',
    });
  }, [activeIndex, open]);

  const listboxId = id ? `${id}-listbox` : undefined;
  const searchId = id ? `${id}-search` : undefined;

  const results = (
    <div
      id={listboxId}
      role="listbox"
      aria-label={placeholder}
      className="min-h-0 max-h-72 flex-1 overflow-y-auto overscroll-contain"
    >
      {loading && filteredItems.length === 0 ? (
        <div className="flex min-h-20 items-center justify-center gap-2 text-sm text-muted">
          <LoaderCircle
            className="h-4 w-4 animate-spin"
            aria-hidden="true"
          />
          <span>{t('common.loading')}</span>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="px-4 py-8 text-center text-sm text-muted">
          {emptyText}
        </div>
      ) : (
        filteredItems.map((item, index) => {
          const itemId = getId(item);
          const label = getLabel(item);
          const sublabel = getSublabel?.(item);
          const selected = itemId === value;
          const active = index === activeIndex;

          return (
            <button
              key={itemId}
              id={`${id ?? 'search-select'}-option-${index}`}
              ref={(element) => {
                optionRefs.current[index] = element;
              }}
              type="button"
              role="option"
              aria-selected={selected}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => selectItem(item)}
              className={cn(
                'flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2',
                'text-left transition-colors',
                active ? 'bg-neutral-soft' : 'bg-surface',
                'hover:bg-neutral-soft',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
              )}
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-ink">
                  {label}
                </span>

                {sublabel && (
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {sublabel}
                  </span>
                )}
              </span>

              {selected && (
                <Check
                  className="h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })
      )}
    </div>
  );

  const searchBox = (
    <div className="relative">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
        aria-hidden="true"
      />

      <input
        ref={inputRef}
        id={searchId}
        type="search"
        value={search}
        onChange={(event) => setSearch(event.currentTarget.value)}
        onKeyDown={handleKeyDown}
        placeholder="Search..."
        autoComplete="off"
        aria-controls={listboxId}
        aria-activedescendant={
          filteredItems[activeIndex]
            ? `${id ?? 'search-select'}-option-${activeIndex}`
            : undefined
        }
        className={cn(
          'min-h-11 w-full rounded border border-line bg-surface pl-9 pr-3',
          'text-sm text-ink placeholder:text-muted outline-none',
          'focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20',
        )}
      />
    </div>
  );

  return (
    <div className={cn('relative w-full', className)}>
      <div className="relative">
        <button
          ref={triggerRef}
          id={id}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-invalid={invalid || undefined}
          onClick={() => setOpen((current) => !current)}
          className={cn(
            'min-h-11 w-full rounded border bg-surface px-3 pr-10',
            'text-left text-sm outline-none transition-colors',
            'focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20',
            'disabled:cursor-not-allowed disabled:opacity-60',
            invalid
              ? 'border-bad focus-visible:border-bad focus-visible:ring-bad/20'
              : 'border-line',
          )}
        >
          <span
            className={cn(
              'block truncate',
              selectedLabel ? 'text-ink' : 'text-muted',
            )}
          >
            {selectedLabel || placeholder}
          </span>
        </button>

        {clearable && value && !disabled && (
          <button
            type="button"
            aria-label="Clear selection"
            onClick={(event) => {
              event.stopPropagation();
              clearSelection();
            }}
            className="touch absolute right-8 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-muted hover:bg-neutral-soft hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}

        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
      </div>

      <FloatingPanel
        open={open}
        anchorRef={triggerRef}
        onClose={close}
        title={placeholder}
        minWidth={240}
      >
        <div className="border-b border-line p-2">{searchBox}</div>

        {results}
      </FloatingPanel>
    </div>
  );
}