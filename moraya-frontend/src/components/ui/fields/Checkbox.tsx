import { Check, Minus } from 'lucide-react';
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
  /** Shows a dash: some, but not all, of a group are ticked. */
  indeterminate?: boolean;
  /** Name for screen readers when `label` is empty. */
  ariaLabel?: string;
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
  indeterminate = false,
  ariaLabel,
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
          aria-label={ariaLabel}
          aria-checked={indeterminate ? 'mixed' : checked}
          ref={(element) => {
            if (element) element.indeterminate = indeterminate;
          }}
          onChange={(event) => onChange(event.currentTarget.checked)}
          className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />

        <span
          aria-hidden="true"
          className={cn(
            'flex h-5 w-5 items-center justify-center rounded border',
            'text-white transition-colors',
            // Plain classes lose to the peer-checked ones, so a dash needs
            // its own colours instead of an override.
            indeterminate
              ? 'border-primary bg-primary'
              : 'border-line bg-surface',
            'peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2',
            'peer-checked:border-primary peer-checked:bg-primary',
            'peer-disabled:cursor-not-allowed',
          )}
        >
          {indeterminate ? (
            <Minus className="h-3.5 w-3.5" />
          ) : (
            checked && <Check className="h-3.5 w-3.5" />
          )}
        </span>
      </span>

      <span className="min-w-0">{label}</span>
    </label>
  );
}