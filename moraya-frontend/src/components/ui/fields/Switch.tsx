import { cn } from '../../../lib/cn';

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  id?: string;
  name?: string;
  className?: string;
}

export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
  id,
  name,
  className,
}: SwitchProps) {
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
      <span className="relative flex h-6 w-11 shrink-0 items-center">
        <input
          id={inputId}
          name={name}
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.currentTarget.checked)}
          className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
        />

        <span
          aria-hidden="true"
          className={cn(
            'absolute inset-0 rounded-full border border-line bg-neutral-soft transition-colors',
            'peer-checked:border-primary peer-checked:bg-primary',
            'peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2',
          )}
        />

        <span
          aria-hidden="true"
          className={cn(
            'absolute left-0.5 h-5 w-5 rounded-full bg-surface shadow-sm transition-transform',
            'peer-checked:translate-x-5',
          )}
        />
      </span>

      <span className="min-w-0">{label}</span>
    </label>
  );
}