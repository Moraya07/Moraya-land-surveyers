import type { InputHTMLAttributes } from 'react';
import { cn } from '../../../lib/cn';

interface NativeDateFieldProps {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  id?: string;
  disabled?: boolean;
  required?: boolean;
  invalid?: boolean;
  name?: string;
  className?: string;
}

function NativeDateField({
  type,
  value,
  onChange,
  min,
  max,
  id,
  disabled,
  required,
  invalid,
  name,
  className,
}: NativeDateFieldProps & {
  type: InputHTMLAttributes<HTMLInputElement>['type'];
}) {
  return (
    <input
      id={id}
      name={name}
      type={type}
      value={value}
      min={min}
      max={max}
      disabled={disabled}
      required={required}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid && id ? `${id}-error` : undefined}
      onChange={(event) => onChange(event.currentTarget.value)}
      className={cn(
        'min-h-11 w-full min-w-0 rounded border bg-surface px-3',
        'text-sm text-ink',
        'border-line outline-none transition-colors',
        'focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20',
        'disabled:cursor-not-allowed disabled:opacity-60',
        invalid && 'border-bad focus-visible:border-bad focus-visible:ring-bad/20',
        className,
      )}
    />
  );
}

export type DateInputProps = NativeDateFieldProps;

export function DateInput(props: DateInputProps) {
  return <NativeDateField {...props} type="date" />;
}

export type TimeInputProps = NativeDateFieldProps;

export function TimeInput(props: TimeInputProps) {
  return <NativeDateField {...props} type="time" />;
}

export type MonthInputProps = NativeDateFieldProps;

export function MonthInput(props: MonthInputProps) {
  return <NativeDateField {...props} type="month" />;
}