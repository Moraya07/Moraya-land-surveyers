import { Check } from 'lucide-react';
import { cn } from '../../../lib/cn';

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  id?: string;
  name?: string;
  required?: boolean;
  className?: string;
}

export function Checkbox({
  checked,
  onChange,
  label,
  disabled = false,
  id,
  name,
  required,
  className,
}: CheckboxProps) {
  const inputId = id ?? name;

  return (
    <label
      htmlFor={inputId}
      className={cn(
        'touch inline-flex min-w-0 cursor-pointer items-center gap-3',
        'text-sm text-ink',
        disabled && 'cursor-not-allowed opacity-60',
        className,
      )}
    >
      <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
        <input
          id={inputId}
          name={name}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          required={required}
          onChange={(event) => onChange(event.currentTarget.checked)}
          className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />

        <span
          aria-hidden="true"
          className={cn(
            'flex h-5 w-5 items-center justify-center rounded border',
            'border-line bg-surface text-white transition-colors',
            'peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2',
            'peer-checked:border-primary peer-checked:bg-primary',
            'peer-disabled:cursor-not-allowed',
          )}
        >
          {checked && <Check className="h-3.5 w-3.5" />}
        </span>
      </span>

      <span className="min-w-0">{label}</span>
    </label>
  );
}