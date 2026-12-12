import { Check } from 'lucide-react';
import { cn } from '../../../lib/cn';

export interface MultiChipOption<T extends string = string> {
  value: T;
  label: string;
}

export interface MultiChipSelectProps<T extends string = string> {
  id?: string;
  value: readonly T[];
  onChange: (value: T[]) => void;
  options: readonly MultiChipOption<T>[];
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  ariaLabel?: string;
}

/**
 * Pick many options with tappable chips (works well on phones).
 * Each chip is a toggle button: tap to select, tap again to remove.
 * Chips wrap onto new lines, so nothing is hidden off screen.
 * The selected values are returned in the order of `options`.
 */
export function MultiChipSelect<T extends string = string>({
  id,
  value,
  onChange,
  options,
  disabled = false,
  invalid = false,
  className,
  ariaLabel,
}: MultiChipSelectProps<T>) {
  function toggle(option: T) {
    const next = value.includes(option)
      ? value.filter((item) => item !== option)
      : [...value, option];

    onChange(options.map((o) => o.value).filter((v) => next.includes(v)));
  }

  return (
    <div
      id={id}
      role="group"
      aria-label={ariaLabel}
      aria-invalid={invalid || undefined}
      className={cn('flex flex-wrap gap-2', className)}
    >
      {options.map((option) => {
        const selected = value.includes(option.value);

        return (
          <button
            key={option.value}
            type="button"
            role="checkbox"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => toggle(option.value)}
            className={cn(
              'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-medium',
              'transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              selected
                ? 'border-primary bg-primary text-white'
                : invalid
                  ? 'border-bad bg-surface text-ink'
                  : 'border-line bg-surface text-ink hover:border-primary',
              'disabled:cursor-not-allowed disabled:opacity-60',
            )}
          >
            {selected && <Check aria-hidden="true" className="h-4 w-4" />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
