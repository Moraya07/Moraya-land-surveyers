import { cn } from '../../../lib/cn';

export interface SegmentedOption {
  value: string;
  label: string;
}

export interface SegmentedControlProps {
  value: string;
  onChange: (value: string) => void;
  options: SegmentedOption[];
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function SegmentedControl({
  value,
  onChange,
  options,
  disabled = false,
  className,
  ariaLabel,
}: SegmentedControlProps) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        'no-scrollbar flex w-full min-w-0 gap-1 overflow-x-auto rounded-lg border border-line bg-page p-1',
        className,
      )}
    >
      {options.map((option) => {
        const selected = value === option.value;

        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'min-h-10 flex-auto shrink-0 rounded px-3 text-sm font-medium',
              'whitespace-nowrap transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              selected
                ? 'bg-surface text-ink shadow-sm'
                : 'bg-transparent text-muted hover:text-ink',
              'disabled:cursor-not-allowed disabled:opacity-60',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}