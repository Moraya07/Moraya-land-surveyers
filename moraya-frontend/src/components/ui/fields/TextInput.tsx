import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '../../../lib/cn';

export interface TextInputProps
  extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(
  function TextInput(
    {
      invalid = false,
      className,
      type = 'text',
      id,
      'aria-describedby': ariaDescribedBy,
      ...props
    },
    ref,
  ) {
    const errorId = id ? `${id}-error` : undefined;

    return (
      <input
        ref={ref}
        id={id}
        type={type}
        aria-invalid={invalid || undefined}
        aria-describedby={
          [ariaDescribedBy, invalid ? errorId : undefined]
            .filter(Boolean)
            .join(' ') || undefined
        }
        className={cn(
          'min-h-11 w-full min-w-0 rounded border bg-surface px-3',
          'text-sm text-ink placeholder:text-muted',
          'border-line outline-none transition-colors',
          'focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20',
          'disabled:cursor-not-allowed disabled:opacity-60',
          invalid && 'border-bad focus-visible:border-bad focus-visible:ring-bad/20',
          className,
        )}
        {...props}
      />
    );
  },
);

TextInput.displayName = 'TextInput';