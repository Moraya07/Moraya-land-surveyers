
import { lockBodyScroll } from '../../lib/scrollLock';
import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useT } from '../../i18n';
import { cn } from '../../lib/cn';
import { useVisibleArea } from '../../lib/useVisibleArea';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md';
}

const focusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
}: DialogProps) {
  const { t } = useT();
  // Phones only: keep the sheet above the on-screen keyboard.
  const phone =
    typeof window !== 'undefined' &&
    window.matchMedia('(max-width: 639px)').matches;
  const visibleArea = useVisibleArea(open && phone);

  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || typeof document === 'undefined') {
      return;
    }

    const previousFocus = document.activeElement as HTMLElement | null;
    const unlockScroll = lockBodyScroll();

    const focusTimer = window.setTimeout(() => {
      const first = panelRef.current?.querySelector<HTMLElement>(
        focusableSelector,
      );

      (first ?? panelRef.current)?.focus();
    }, 0);

    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== 'Tab' || !panelRef.current) {
        return;
      }

      const elements = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          focusableSelector,
        ),
      );

      if (elements.length === 0) {
        event.preventDefault();
        panelRef.current.focus();
        return;
      }

      const first = elements[0];
      const last = elements[elements.length - 1];

      if (
        event.shiftKey &&
        document.activeElement === first
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === last
      ) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);

      unlockScroll();

      previousFocus?.focus();
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-x-0 z-50 flex animate-fade-in items-end justify-center bg-black/50 sm:items-center sm:p-4"
      style={
        visibleArea
          ? { top: visibleArea.top, height: visibleArea.height }
          : { top: 0, bottom: 0 }
      }
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={
          visibleArea
            ? { maxHeight: Math.round(visibleArea.height * 0.96) }
            : undefined
        }
        className={cn(
          'flex max-h-[90dvh] w-full animate-sheet-up flex-col overflow-hidden rounded-t-xl border border-b-0 border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-xl outline-none sm:animate-dialog-pop sm:rounded-lg sm:border-b sm:pb-0',
          size === 'sm'
            ? 'sm:max-w-[400px]'
            : 'sm:max-w-[560px]',
        )}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-line sm:hidden"
        />

        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2
            id={titleId}
            className="text-base font-semibold text-ink"
          >
            {title}
          </h2>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="touch inline-flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-neutral-soft hover:text-ink"
          >
            <X size={19} aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {children}
        </div>

        {footer && (
          <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-line p-4 max-sm:[&>button]:w-full sm:flex-row sm:flex-wrap sm:justify-end">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
