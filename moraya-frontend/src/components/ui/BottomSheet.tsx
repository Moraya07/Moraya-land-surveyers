import { lockBodyScroll } from '../../lib/scrollLock';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useT } from '../../i18n';
import { useVisibleArea } from '../../lib/useVisibleArea';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  title,
  children,
}: BottomSheetProps) {
  const { t } = useT();
  const visibleArea = useVisibleArea(open);
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;

    const unlockScroll = lockBodyScroll();
    const previousFocus = document.activeElement as HTMLElement | null;

    panelRef.current?.focus();

    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }

    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      unlockScroll();
      previousFocus?.focus();
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-x-0 z-50 flex animate-fade-in items-end bg-black/50"
      style={
        visibleArea
          ? { top: visibleArea.top, height: visibleArea.height }
          : { top: 0, bottom: 0 }
      }
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={
          visibleArea
            ? { maxHeight: Math.round(visibleArea.height * 0.94) }
            : undefined
        }
        className="flex max-h-[88dvh] w-full animate-sheet-up flex-col rounded-t-xl border border-b-0 border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-xl outline-none"
      >
        <div className="flex shrink-0 flex-col items-center px-4 pt-2">
          <div
            aria-hidden="true"
            className="mb-3 h-1.5 w-10 rounded-full bg-line"
          />
          <div className="flex min-h-12 w-full items-center justify-between gap-3 border-b border-line pb-3">
            <h2 id={titleId} className="text-base font-semibold text-ink">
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
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </section>
    </div>,
    document.body,
  );
}