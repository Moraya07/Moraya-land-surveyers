import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type KeyboardEvent,
} from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useT } from '../../../i18n';
import { cn } from '../../../lib/cn';
import {
  currentMonth,
  formatDate,
  formatMonth,
  shiftDays,
  todayISO,
} from '../../../lib/format';
import { FloatingPanel } from './FloatingPanel';

/* ------------------------------------------------------------------ */
/* Date helpers (plain ISO strings, no time zones involved)            */
/* ------------------------------------------------------------------ */

const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const MONTHS_MR = [
  'जानेवारी', 'फेब्रुवारी', 'मार्च', 'एप्रिल', 'मे', 'जून',
  'जुलै', 'ऑगस्ट', 'सप्टेंबर', 'ऑक्टोबर', 'नोव्हेंबर', 'डिसेंबर',
];

const SHORT_MONTHS_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const SHORT_MONTHS_MR = [
  'जाने', 'फेब्रु', 'मार्च', 'एप्रि', 'मे', 'जून',
  'जुलै', 'ऑग', 'सप्टें', 'ऑक्टो', 'नोव्हें', 'डिसें',
];

const WEEKDAYS_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WEEKDAYS_MR = ['रवि', 'सोम', 'मंगळ', 'बुध', 'गुरु', 'शुक्र', 'शनि'];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function toISO(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

function parseISO(
  value: string,
): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) return null;

  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function weekdayOf(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function addMonths(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;

  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

function monthKey(year: number, month: number): string {
  return `${year}-${pad(month)}`;
}

/* ------------------------------------------------------------------ */
/* Calendar panel                                                      */
/* ------------------------------------------------------------------ */

type PickerMode = 'date' | 'month';
type PanelView = 'days' | 'months' | 'years';

interface CalendarPanelProps {
  mode: PickerMode;
  value: string;
  min?: string;
  max?: string;
  hint: string;
  required: boolean;
  onPick: (value: string) => void;
  onClear: () => void;
}

function CalendarPanel({
  mode,
  value,
  min,
  max,
  hint,
  required,
  onPick,
  onClear,
}: CalendarPanelProps) {
  const { t, lang } = useT();

  const months = lang === 'mr' ? MONTHS_MR : MONTHS_EN;
  const shortMonths = lang === 'mr' ? SHORT_MONTHS_MR : SHORT_MONTHS_EN;
  const weekdays = lang === 'mr' ? WEEKDAYS_MR : WEEKDAYS_EN;

  const today = todayISO();
  const thisMonth = currentMonth();

  const minDay = min && mode === 'date' ? min : undefined;
  const maxDay = max && mode === 'date' ? max : undefined;
  const minMonth = min ? min.slice(0, 7) : undefined;
  const maxMonth = max ? max.slice(0, 7) : undefined;

  const initialDay = (() => {
    let candidate = parseISO(value) ? value : today;

    if (minDay && candidate < minDay) candidate = minDay;
    if (maxDay && candidate > maxDay) candidate = maxDay;

    return candidate;
  })();

  const initialParts = parseISO(
    mode === 'month' ? `${value.slice(0, 7) || thisMonth}-01` : initialDay,
  ) ?? parseISO(today)!;

  const [view, setView] = useState<PanelView>(
    mode === 'month' ? 'months' : 'days',
  );
  const [cursor, setCursor] = useState({
    year: initialParts.year,
    month: initialParts.month,
  });
  const [focusDay, setFocusDay] = useState(initialDay);
  const [yearPageStart, setYearPageStart] = useState(
    initialParts.year - (initialParts.year % 12),
  );

  const gridRef = useRef<HTMLDivElement>(null);
  const wantFocusRef = useRef(mode === 'date');

  useEffect(() => {
    if (view !== 'days' || !wantFocusRef.current) return;

    wantFocusRef.current = false;

    // Wait one tick: the panel is positioned just after it mounts.
    const timer = window.setTimeout(() => {
      gridRef.current
        ?.querySelector<HTMLElement>(`[data-date="${focusDay}"]`)
        ?.focus();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [view, focusDay, cursor.year, cursor.month]);

  /* ---- range checks ---- */

  const dayDisabled = useCallback(
    (iso: string) =>
      Boolean((minDay && iso < minDay) || (maxDay && iso > maxDay)),
    [minDay, maxDay],
  );

  const monthDisabled = useCallback(
    (year: number, month: number) => {
      const key = monthKey(year, month);

      return Boolean(
        (minMonth && key < minMonth) || (maxMonth && key > maxMonth),
      );
    },
    [minMonth, maxMonth],
  );

  const yearDisabled = useCallback(
    (year: number) =>
      Boolean(
        (minMonth && `${year}-12` < minMonth) ||
          (maxMonth && `${year}-01` > maxMonth),
      ),
    [minMonth, maxMonth],
  );

  /* ---- hint text under the title ---- */

  const rangeText = (() => {
    const format = mode === 'month' ? formatMonth : formatDate;
    const nowKey = mode === 'month' ? thisMonth : today;

    if (max && !min && max === nowKey) {
      return t(mode === 'month' ? 'picker.noFutureMonth' : 'picker.noFuture');
    }
    if (min && max) {
      return t('picker.between', { from: format(min), to: format(max) });
    }
    if (max) return t('picker.latest', { date: format(max) });
    if (min) return t('picker.earliest', { date: format(min) });

    return '';
  })();

  /* ---- navigation ---- */

  function goToMonth(delta: number) {
    setCursor((current) => addMonths(current.year, current.month, delta));
  }

  function moveFocusTo(iso: string) {
    const parts = parseISO(iso);

    if (!parts || dayDisabled(iso)) return;

    wantFocusRef.current = true;
    setFocusDay(iso);
    setCursor({ year: parts.year, month: parts.month });
  }

  function onGridKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const parts = parseISO(focusDay);

    if (!parts) return;

    const weekday = weekdayOf(parts.year, parts.month, parts.day);
    let target = '';

    switch (event.key) {
      case 'ArrowLeft':
        target = shiftDays(focusDay, -1);
        break;
      case 'ArrowRight':
        target = shiftDays(focusDay, 1);
        break;
      case 'ArrowUp':
        target = shiftDays(focusDay, -7);
        break;
      case 'ArrowDown':
        target = shiftDays(focusDay, 7);
        break;
      case 'Home':
        target = shiftDays(focusDay, -weekday);
        break;
      case 'End':
        target = shiftDays(focusDay, 6 - weekday);
        break;
      case 'PageUp':
      case 'PageDown': {
        const next = addMonths(
          parts.year,
          parts.month,
          event.key === 'PageUp' ? -1 : 1,
        );

        target = toISO(
          next.year,
          next.month,
          Math.min(parts.day, daysInMonth(next.year, next.month)),
        );
        break;
      }
      default:
        return;
    }

    event.preventDefault();
    moveFocusTo(target);
  }

  function pickDay(iso: string) {
    if (!dayDisabled(iso)) onPick(iso);
  }

  function pickMonth(month: number) {
    if (monthDisabled(cursor.year, month)) return;

    if (mode === 'month') {
      onPick(monthKey(cursor.year, month));
      return;
    }

    setCursor((current) => ({ ...current, month }));
    setView('days');
  }

  function pickYear(year: number) {
    if (yearDisabled(year)) return;

    setCursor((current) => ({ ...current, year }));
    setView('months');
  }

  const todayDisabled =
    mode === 'month' ? monthDisabled(
      Number(thisMonth.slice(0, 4)),
      Number(thisMonth.slice(5, 7)),
    ) : dayDisabled(today);

  /* ---- shared pieces ---- */

  const navButton =
    'inline-flex h-9 w-9 items-center justify-center rounded-md text-ink hover:bg-neutral-soft disabled:opacity-30 disabled:hover:bg-transparent';

  const titleButton =
    'min-h-9 rounded-md px-2 text-sm font-semibold text-ink hover:bg-neutral-soft';

  /* ---- days view ---- */

  function renderDays() {
    const { year, month } = cursor;
    const total = daysInMonth(year, month);
    const leading = weekdayOf(year, month, 1);

    const prev = addMonths(year, month, -1);
    const next = addMonths(year, month, 1);
    const prevDisabled = Boolean(
      minDay && toISO(prev.year, prev.month, daysInMonth(prev.year, prev.month)) < minDay,
    );
    const nextDisabled = Boolean(
      maxDay && toISO(next.year, next.month, 1) > maxDay,
    );

    // Exactly one day is reachable with Tab; arrow keys move from there.
    const focusInMonth = focusDay.slice(0, 7) === monthKey(year, month);
    let tabStop = focusInMonth ? focusDay : '';

    if (!tabStop || dayDisabled(tabStop)) {
      tabStop = '';

      for (let day = 1; day <= total; day += 1) {
        const iso = toISO(year, month, day);

        if (!dayDisabled(iso)) {
          tabStop = iso;
          break;
        }
      }
    }

    return (
      <>
        <div className="flex items-center justify-between gap-1">
          <button
            type="button"
            className={navButton}
            disabled={prevDisabled}
            aria-label={t('picker.prevMonth')}
            onClick={() => goToMonth(-1)}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={titleButton}
            aria-label={t('picker.chooseMonthYear')}
            onClick={() => setView('months')}
          >
            {months[month - 1]} {year}
          </button>

          <button
            type="button"
            className={navButton}
            disabled={nextDisabled}
            aria-label={t('picker.nextMonth')}
            onClick={() => goToMonth(1)}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-2 grid grid-cols-7 text-center text-[11px] font-medium text-muted">
          {weekdays.map((label) => (
            <span key={label} className="py-1">
              {label}
            </span>
          ))}
        </div>

        <div
          ref={gridRef}
          role="grid"
          aria-label={`${months[month - 1]} ${year}`}
          onKeyDown={onGridKeyDown}
          className="grid grid-cols-7 gap-y-0.5"
        >
          {Array.from({ length: leading }, (_, index) => (
            <span key={`blank-${index}`} aria-hidden="true" />
          ))}

          {Array.from({ length: total }, (_, index) => {
            const day = index + 1;
            const iso = toISO(year, month, day);
            const isSelected = iso === value;
            const isToday = iso === today;
            const disabled = dayDisabled(iso);

            return (
              <button
                key={iso}
                type="button"
                data-date={iso}
                role="gridcell"
                tabIndex={iso === tabStop ? 0 : -1}
                disabled={disabled}
                aria-selected={isSelected}
                aria-current={isToday ? 'date' : undefined}
                aria-label={formatDate(iso)}
                onClick={() => pickDay(iso)}
                className={cn(
                  'mx-auto flex h-9 w-9 items-center justify-center rounded-full text-sm tabular',
                  isSelected
                    ? 'bg-primary font-semibold text-white'
                    : 'text-ink hover:bg-neutral-soft',
                  isToday && !isSelected && 'ring-1 ring-primary',
                  disabled && 'cursor-not-allowed text-muted line-through opacity-40 hover:bg-transparent',
                )}
              >
                {day}
              </button>
            );
          })}
        </div>
      </>
    );
  }

  /* ---- months view ---- */

  function renderMonths() {
    const prevDisabled = yearDisabled(cursor.year - 1);
    const nextDisabled = yearDisabled(cursor.year + 1);
    const selectedKey = value.slice(0, 7);

    return (
      <>
        <div className="flex items-center justify-between gap-1">
          <button
            type="button"
            className={navButton}
            disabled={prevDisabled}
            aria-label={t('picker.prevYear')}
            onClick={() =>
              setCursor((current) => ({ ...current, year: current.year - 1 }))
            }
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={titleButton}
            aria-label={t('picker.chooseYear')}
            onClick={() => {
              setYearPageStart(cursor.year - (cursor.year % 12));
              setView('years');
            }}
          >
            {cursor.year}
          </button>

          <button
            type="button"
            className={navButton}
            disabled={nextDisabled}
            aria-label={t('picker.nextYear')}
            onClick={() =>
              setCursor((current) => ({ ...current, year: current.year + 1 }))
            }
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {shortMonths.map((label, index) => {
            const month = index + 1;
            const disabled = monthDisabled(cursor.year, month);
            const isSelected = monthKey(cursor.year, month) === selectedKey;
            const isCurrent = monthKey(cursor.year, month) === thisMonth;

            return (
              <button
                key={label}
                type="button"
                disabled={disabled}
                aria-pressed={isSelected}
                onClick={() => pickMonth(month)}
                className={cn(
                  'min-h-11 rounded-md text-sm',
                  isSelected
                    ? 'bg-primary font-semibold text-white'
                    : 'text-ink hover:bg-neutral-soft',
                  isCurrent && !isSelected && 'ring-1 ring-primary',
                  disabled && 'cursor-not-allowed text-muted opacity-40 hover:bg-transparent',
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </>
    );
  }

  /* ---- years view ---- */

  function renderYears() {
    const years = Array.from({ length: 12 }, (_, index) => yearPageStart + index);
    const selectedYear = Number(value.slice(0, 4));

    return (
      <>
        <div className="flex items-center justify-between gap-1">
          <button
            type="button"
            className={navButton}
            aria-label={t('picker.prevYears')}
            onClick={() => setYearPageStart((start) => start - 12)}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>

          <span className="text-sm font-semibold text-ink">
            {years[0]} – {years[years.length - 1]}
          </span>

          <button
            type="button"
            className={navButton}
            aria-label={t('picker.nextYears')}
            onClick={() => setYearPageStart((start) => start + 12)}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {years.map((year) => {
            const disabled = yearDisabled(year);
            const isSelected = year === selectedYear;
            const isCurrent = year === Number(thisMonth.slice(0, 4));

            return (
              <button
                key={year}
                type="button"
                disabled={disabled}
                aria-pressed={isSelected}
                onClick={() => pickYear(year)}
                className={cn(
                  'min-h-11 rounded-md text-sm tabular',
                  isSelected
                    ? 'bg-primary font-semibold text-white'
                    : 'text-ink hover:bg-neutral-soft',
                  isCurrent && !isSelected && 'ring-1 ring-primary',
                  disabled && 'cursor-not-allowed text-muted opacity-40 hover:bg-transparent',
                )}
              >
                {year}
              </button>
            );
          })}
        </div>
      </>
    );
  }

  return (
    <div className="p-3">
      <div className="mb-2 border-b border-line pb-2">
        <p className="text-sm font-semibold text-ink">{hint}</p>

        {rangeText && (
          <p className="mt-0.5 text-xs leading-snug text-muted">{rangeText}</p>
        )}
      </div>

      {view === 'days' && renderDays()}
      {view === 'months' && renderMonths()}
      {view === 'years' && renderYears()}

      <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
        <button
          type="button"
          disabled={todayDisabled}
          onClick={() => onPick(mode === 'month' ? thisMonth : today)}
          className="min-h-9 rounded-md px-2 text-sm font-medium text-primary hover:bg-neutral-soft disabled:opacity-40 disabled:hover:bg-transparent"
        >
          {mode === 'month' ? t('picker.thisMonth') : t('picker.today')}
        </button>

        {!required && value && (
          <button
            type="button"
            onClick={onClear}
            className="min-h-9 rounded-md px-2 text-sm font-medium text-muted hover:bg-neutral-soft hover:text-ink"
          >
            {t('picker.clear')}
          </button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Field (the button the person sees)                                  */
/* ------------------------------------------------------------------ */

interface PickerFieldProps {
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
  /**
   * Short text that says which date this is, e.g. "From date".
   * Shown inside the empty field and as the heading of the calendar.
   */
  hint?: string;
  'aria-label'?: string;
}

function PickerField({
  mode,
  value,
  onChange,
  min,
  max,
  id,
  disabled = false,
  required = false,
  invalid = false,
  className,
  hint,
  'aria-label': ariaLabel,
}: PickerFieldProps & { mode: PickerMode }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const fallback = t(
    mode === 'month' ? 'picker.selectMonth' : 'picker.selectDate',
  );
  const label = hint ?? ariaLabel ?? fallback;

  const display = value
    ? mode === 'month'
      ? formatMonth(value)
      : formatDate(value)
    : '';

  const close = useCallback(() => setOpen(false), []);

  function handlePick(next: string) {
    onChange(next);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleClear() {
    onChange('');
    setOpen(false);
    triggerRef.current?.focus();
  }

  const canClear = !required && Boolean(value) && !disabled;

  return (
    <div className="relative w-full min-w-0">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={invalid || undefined}
        aria-label={ariaLabel}
        aria-describedby={invalid && id ? `${id}-error` : undefined}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          'min-h-11 w-full min-w-0 rounded border bg-surface pl-3 text-left text-sm',
          canClear ? 'pr-16' : 'pr-10',
          'outline-none transition-colors',
          'focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20',
          'disabled:cursor-not-allowed disabled:opacity-60',
          invalid
            ? 'border-bad focus-visible:border-bad focus-visible:ring-bad/20'
            : 'border-line',
          open && 'border-primary ring-2 ring-primary/20',
          className,
        )}
      >
        <span
          className={cn('block truncate', display ? 'text-ink' : 'text-muted')}
        >
          {display || label}
        </span>
      </button>

      {canClear && (
        <button
          type="button"
          aria-label={t('picker.clear')}
          onClick={handleClear}
          className="absolute right-8 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-muted hover:bg-neutral-soft hover:text-ink"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}

      <CalendarDays
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
      />

      <FloatingPanel
        open={open}
        anchorRef={triggerRef}
        onClose={close}
        title={label}
        width={296}
      >
        <CalendarPanel
          mode={mode}
          value={value}
          min={min}
          max={max}
          hint={label}
          required={required}
          onPick={handlePick}
          onClear={handleClear}
        />
      </FloatingPanel>
    </div>
  );
}

export type DateInputProps = PickerFieldProps;

export function DateInput(props: DateInputProps) {
  return <PickerField {...props} mode="date" />;
}

export type MonthInputProps = PickerFieldProps;

export function MonthInput(props: MonthInputProps) {
  return <PickerField {...props} mode="month" />;
}

/* ------------------------------------------------------------------ */
/* Time stays a simple native field                                    */
/* ------------------------------------------------------------------ */

export interface TimeInputProps {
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

export function TimeInput({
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
}: TimeInputProps) {
  const type: InputHTMLAttributes<HTMLInputElement>['type'] = 'time';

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
