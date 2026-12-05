import { useEffect, useRef, useState } from 'react';
import { parseRupeesToPaise, paiseToRupeesText } from '../../../lib/format';
import { cn } from '../../../lib/cn';

export interface MoneyInputProps {
  value: number | null;
  onChange: (paise: number | null) => void;
  id?: string;
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
  name?: string;
  required?: boolean;
  className?: string;
}

function sanitizeMoneyText(value: string): string {
  const cleaned = value.replace(/[^\d.,\s]/g, '').replace(/,/g, '');

  const decimalIndex = cleaned.indexOf('.');

  if (decimalIndex === -1) {
    return cleaned;
  }

  const integerPart = cleaned.slice(0, decimalIndex);
  const decimalPart = cleaned
    .slice(decimalIndex + 1)
    .replace(/\./g, '')
    .slice(0, 2);

  return `${integerPart}.${decimalPart}`;
}

export function MoneyInput({
  value,
  onChange,
  id,
  placeholder = '0.00',
  invalid = false,
  disabled = false,
  name,
  required,
  className,
}: MoneyInputProps) {
  const [text, setText] = useState(() => paiseToRupeesText(value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setText(paiseToRupeesText(value));
    }
  }, [value]);

  function handleChange(nextText: string) {
    const sanitized = sanitizeMoneyText(nextText);

    setText(sanitized);

    if (sanitized.trim() === '') {
      onChange(null);
      return;
    }

    onChange(parseRupeesToPaise(sanitized));
  }

  function handleBlur() {
    focusedRef.current = false;
    setText(paiseToRupeesText(value));
  }

  return (
    <div className="relative w-full">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted"
      >
        ₹
      </span>

      <input
        id={id}
        name={name}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid && id ? `${id}-error` : undefined}
        onFocus={() => {
          focusedRef.current = true;
        }}
        onChange={(event) => handleChange(event.currentTarget.value)}
        onBlur={handleBlur}
        className={cn(
          'min-h-11 w-full rounded border bg-surface py-2 pl-8 pr-3',
          'text-right text-sm tabular-nums text-ink placeholder:text-muted',
          'border-line outline-none transition-colors',
          'focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20',
          'disabled:cursor-not-allowed disabled:opacity-60',
          invalid && 'border-bad focus-visible:border-bad focus-visible:ring-bad/20',
          className,
        )}
      />
    </div>
  );
}