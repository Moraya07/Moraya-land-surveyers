import {
  forwardRef,
  useState,
  type InputHTMLAttributes,
} from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../../../lib/cn';

export interface PasswordInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  invalid?: boolean;
}

export const PasswordInput = forwardRef<
  HTMLInputElement,
  PasswordInputProps
>(function PasswordInput(
  {
    invalid = false,
    className,
    id,
    disabled,
    'aria-describedby': ariaDescribedBy,
    ...props
  },
  ref,
) {
  const [visible, setVisible] = useState(false);
  const errorId = id ? `${id}-error` : undefined;

  return (
    <div className="relative w-full">
      <input
        ref={ref}
        id={id}
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={
          [ariaDescribedBy, invalid ? errorId : undefined]
            .filter(Boolean)
            .join(' ') || undefined
        }
        className={cn(
          'min-h-11 w-full rounded border bg-surface px-3 pr-12',
          'text-sm text-ink placeholder:text-muted',
          'border-line outline-none transition-colors',
          'focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20',
          'disabled:cursor-not-allowed disabled:opacity-60',
          invalid && 'border-bad focus-visible:border-bad focus-visible:ring-bad/20',
          className,
        )}
        {...props}
      />

      <button
        type="button"
        disabled={disabled}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        onClick={() => setVisible((current) => !current)}
        className={cn(
          'touch absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2',
          'items-center justify-center rounded text-muted hover:bg-neutral-soft hover:text-ink',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
          'disabled:cursor-not-allowed disabled:opacity-60',
        )}
      >
        {visible ? (
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Eye className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
});

PasswordInput.displayName = 'PasswordInput';