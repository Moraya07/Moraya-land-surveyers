import type { SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../../lib/cn';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  invalid?: boolean;
}

export function Select({
  value,
  onChange,
  options,
  placeholder,
  invalid = false,
  className,
  id,
  disabled,
  ...props
}: SelectProps) {
  return (
    <div className="relative w-full">
      <select
        {...props}
        id={id}
        value={value}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid && id ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.currentTarget.value)}
        className={cn(
          'min-h-11 w-full appearance-none rounded border bg-surface',
          'px-3 pr-10 text-sm text-ink',
          'border-line outline-none transition-colors',
          'focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20',
          'disabled:cursor-not-allowed disabled:opacity-60',
          invalid && 'border-bad focus-visible:border-bad focus-visible:ring-bad/20',
          !value && placeholder && 'text-muted',
          className,
        )}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}

        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>

      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
      />
    </div>
  );
}