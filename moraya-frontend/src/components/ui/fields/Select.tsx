import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useT } from '../../../i18n';
import { cn } from '../../../lib/cn';
import { FloatingPanel } from './FloatingPanel';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  /** Shown while nothing is chosen. Also acts as the "clear / all" row. */
  placeholder?: string;
  invalid?: boolean;
  className?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  required?: boolean;
  'aria-label'?: string;
}

/**
 * Custom dropdown. Same props as the old native select, so every
 * screen gets the same look, keyboard support and phone bottom sheet.
 */
export function Select({
  value,
  onChange,
  options,
  placeholder,
  invalid = false,
  className,
  id,
  disabled = false,
  required = false,
  'aria-label': ariaLabel,
}: SelectProps) {
  const { t } = useT();
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const listboxId = `${baseId}-listbox`;

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // A placeholder such as "All statuses" is also the way back to "no filter".
  const allowEmpty = Boolean(placeholder) && !required;

  const rows = useMemo<SelectOption[]>(
    () =>
      allowEmpty
        ? [{ value: '', label: placeholder ?? '' }, ...options]
        : options,
    [allowEmpty, placeholder, options],
  );

  const selected = options.find((option) => option.value === value);
  const display = selected?.label ?? placeholder ?? '';
  const title = ariaLabel ?? placeholder ?? t('picker.select');

  const close = useCallback(() => setOpen(false), []);

  function openList() {
    if (disabled) return;

    const index = rows.findIndex((row) => row.value === value);
    setActiveIndex(index >= 0 ? index : 0);
    setOpen(true);
  }

  function choose(index: number) {
    const row = rows[index];

    if (!row) return;

    onChange(row.value);
    setOpen(false);
    triggerRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;

    // Wait one tick: the panel is positioned just after it mounts.
    const timer = window.setTimeout(() => {
      listRef.current?.focus({ preventScroll: true });
    }, 0);

    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      openList();
    }
  }

  function onListKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = rows.length - 1;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setActiveIndex((current) => Math.min(current + 1, last));
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActiveIndex((current) => Math.max(current - 1, 0));
        break;
      case 'Home':
        event.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        event.preventDefault();
        setActiveIndex(last);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        choose(activeIndex);
        break;
      default:
        break;
    }
  }

  return (
    <div className="relative w-full">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-invalid={invalid || undefined}
        aria-label={ariaLabel}
        aria-describedby={invalid && id ? `${id}-error` : undefined}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onTriggerKeyDown}
        className={cn(
          'min-h-11 w-full rounded border bg-surface px-3 pr-10',
          'text-left text-sm outline-none transition-colors',
          'focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20',
          'disabled:cursor-not-allowed disabled:opacity-60',
          invalid
            ? 'border-bad focus-visible:border-bad focus-visible:ring-bad/20'
            : 'border-line',
          open && 'border-primary ring-2 ring-primary/20',
          className,
        )}
      >
        <span
          className={cn(
            'block truncate',
            selected ? 'text-ink' : 'text-muted',
          )}
        >
          {display}
        </span>
      </button>

      <ChevronDown
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted transition-transform',
          open && 'rotate-180',
        )}
      />

      <FloatingPanel
        open={open}
        anchorRef={triggerRef}
        onClose={close}
        title={title}
        minWidth={200}
      >
        <div
          ref={listRef}
          id={listboxId}
          role="listbox"
          tabIndex={-1}
          aria-label={title}
          aria-activedescendant={`${listboxId}-option-${activeIndex}`}
          onKeyDown={onListKeyDown}
          className="max-h-72 overflow-y-auto overscroll-contain py-1 outline-none"
        >
          {rows.map((row, index) => {
            const isSelected = row.value === value;
            const isActive = index === activeIndex;
            const isPlaceholderRow = allowEmpty && index === 0;

            return (
              <button
                key={`${row.value}-${index}`}
                id={`${listboxId}-option-${index}`}
                data-index={index}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(index)}
                className={cn(
                  'flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2',
                  'text-left text-sm transition-colors',
                  isActive ? 'bg-neutral-soft' : 'bg-surface',
                  isPlaceholderRow ? 'text-muted' : 'text-ink',
                  isSelected && !isPlaceholderRow && 'font-medium',
                )}
              >
                <span className="min-w-0 truncate">{row.label}</span>

                {isSelected && (
                  <Check
                    className="h-4 w-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </FloatingPanel>
    </div>
  );
}
