import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { Check, ChevronDown, LoaderCircle, Search, X } from 'lucide-react';
import { useDebounced } from '../../../lib/useDebounced';
import { cn } from '../../../lib/cn';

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
  const [isDesktop, setIsDesktop] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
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
    const media = window.matchMedia('(min-width: 1024px)');

    const updateViewport = () => {
      setIsDesktop(media.matches);
    };

    updateViewport();
    media.addEventListener('change', updateViewport);

    return () => {
      media.removeEventListener('change', updateViewport);
    };
  }, []);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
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

  useEffect(() => {
    if (!open || isDesktop) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open, isDesktop]);

  useEffect(() => {
    if (!open || !isDesktop) {
      return;
    }

    function handlePointerDown(event: MouseEvent) {
      if (
        rootRef.current &&
        !rootRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open, isDesktop]);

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
      className="max-h-72 overflow-y-auto overscroll-contain"
    >
      {loading && filteredItems.length === 0 ? (
        <div className="flex min-h-20 items-center justify-center gap-2 text-sm text-muted">
          <LoaderCircle
            className="h-4 w-4 animate-spin"
            aria-hidden="true"
          />
          <span>Loading...</span>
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
    <div ref={rootRef} className={cn('relative w-full', className)}>
      <div className="relative">
        <button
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

      {open && isDesktop && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1 overflow-hidden rounded-lg border border-line bg-surface shadow-lg">
          <div className="border-b border-line p-2">
            {searchBox}
          </div>

          {results}
        </div>
      )}

      {open && !isDesktop && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-page"
          role="dialog"
          aria-modal="true"
          aria-label={placeholder}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              close();
            }
          }}
        >
          <div className="flex min-h-14 items-center justify-between border-b border-line px-4">
            <h2 className="text-base font-semibold text-ink">
              {placeholder}
            </h2>

            <button
              type="button"
              onClick={close}
              className="touch flex h-11 items-center gap-2 rounded px-3 text-sm font-medium text-ink hover:bg-neutral-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Close
            </button>
          </div>

          <div className="border-b border-line p-3">
            {searchBox}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {results}
          </div>
        </div>
      )}
    </div>
  );
}