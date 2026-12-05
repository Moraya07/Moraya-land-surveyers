import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { cn } from '../../../lib/cn';

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
  showCount?: boolean;
}

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaProps
>(function Textarea(
  {
    invalid = false,
    showCount = false,
    maxLength,
    value,
    defaultValue,
    className,
    id,
    'aria-describedby': ariaDescribedBy,
    ...props
  },
  ref,
) {
  const currentLength =
    value !== undefined
      ? String(value).length
      : String(defaultValue ?? '').length;

  const errorId = id ? `${id}-error` : undefined;

  return (
    <div className="w-full">
      <textarea
        ref={ref}
        id={id}
        maxLength={maxLength}
        value={value}
        defaultValue={defaultValue}
        aria-invalid={invalid || undefined}
        aria-describedby={
          [ariaDescribedBy, invalid ? errorId : undefined]
            .filter(Boolean)
            .join(' ') || undefined
        }
        className={cn(
          'min-h-24 w-full resize-y rounded border bg-surface px-3 py-2.5',
          'text-sm leading-relaxed text-ink placeholder:text-muted',
          'border-line outline-none transition-colors',
          'focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20',
          'disabled:cursor-not-allowed disabled:opacity-60',
          invalid && 'border-bad focus-visible:border-bad focus-visible:ring-bad/20',
          className,
        )}
        {...props}
      />

      {showCount && maxLength !== undefined && (
        <div className="mt-1 text-right text-xs text-muted" aria-live="polite">
          {currentLength}/{maxLength}
        </div>
      )}
    </div>
  );
});

Textarea.displayName = 'Textarea';