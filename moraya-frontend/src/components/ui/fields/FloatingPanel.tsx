import { lockBodyScroll } from '../../../lib/scrollLock';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useT } from '../../../i18n';
import { cn } from '../../../lib/cn';
import { useVisibleArea } from '../../../lib/useVisibleArea';

const MOBILE_QUERY = '(max-width: 639px)';

function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia(MOBILE_QUERY).matches,
  );

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const update = () => setMobile(media.matches);

    update();
    media.addEventListener('change', update);

    return () => media.removeEventListener('change', update);
  }, []);

  return mobile;
}

export interface FloatingPanelProps {
  open: boolean;
  /** The field that opened the panel. Gets focus back on Escape / Tab. */
  anchorRef: RefObject<HTMLElement>;
  onClose: () => void;
  /** Heading used on phones, where the panel becomes a bottom sheet. */
  title: string;
  /** Desktop width in px. Omit to match the field's width. */
  width?: number;
  /** Smallest desktop width in px. */
  minWidth?: number;
  children: ReactNode;
  className?: string;
}

/**
 * Shared popover for the custom dropdown and the date picker.
 *
 * - Rendered in a portal, so tables, cards and dialogs never clip it.
 * - Opens below the field, or above it when there is no room.
 * - Becomes a bottom sheet on phones.
 */
export function FloatingPanel({
  open,
  anchorRef,
  onClose,
  title,
  width,
  minWidth,
  children,
  className,
}: FloatingPanelProps) {
  const { t } = useT();
  const mobile = useIsMobile();
  const panelRef = useRef<HTMLDivElement>(null);
  const visibleArea = useVisibleArea(open && mobile);
  const [style, setStyle] = useState<CSSProperties>({
    position: 'fixed',
    visibility: 'hidden',
  });

  const reposition = useCallback(() => {
    const anchor = anchorRef.current;
    const panel = panelRef.current;

    if (!anchor || !panel) return;

    const rect = anchor.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    const panelWidth = Math.min(
      Math.max(width ?? rect.width, minWidth ?? 0),
      viewportWidth - 16,
    );

    let left = rect.left;
    if (left + panelWidth > viewportWidth - 8) {
      left = viewportWidth - 8 - panelWidth;
    }
    left = Math.max(8, left);

    const spaceBelow = viewportHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const placeAbove =
      panel.offsetHeight > spaceBelow && spaceAbove > spaceBelow;

    const room = Math.max(160, placeAbove ? spaceAbove - 4 : spaceBelow - 4);

    setStyle({
      position: 'fixed',
      left,
      width: panelWidth,
      maxHeight: room,
      ...(placeAbove
        ? { bottom: viewportHeight - rect.top + 4 }
        : { top: rect.bottom + 4 }),
      visibility: 'visible',
    });
  }, [anchorRef, width, minWidth]);

  useLayoutEffect(() => {
    if (open && !mobile) reposition();
  }, [open, mobile, reposition]);

  useEffect(() => {
    if (!open || mobile) return;

    function onScrollOrResize(event: Event) {
      if (
        event.target instanceof Node &&
        panelRef.current?.contains(event.target)
      ) {
        return;
      }
      reposition();
    }

    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);

    // Content can change height while open (results load, search filters).
    const observer =
      typeof ResizeObserver !== 'undefined' && panelRef.current
        ? new ResizeObserver(() => reposition())
        : null;

    if (observer && panelRef.current) observer.observe(panelRef.current);

    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
      observer?.disconnect();
    };
  }, [open, mobile, reposition]);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node | null;

      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;

      // A click on the field's <label> is forwarded to the field, which
      // toggles the panel itself. Closing here would make it reopen.
      const label =
        target instanceof Element ? target.closest('label') : null;
      if (label && label.control === anchorRef.current) return;

      onClose();
    }

    // Escape closes only this panel, not the dialog underneath it.
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;

      event.preventDefault();
      event.stopPropagation();
      onClose();
      anchorRef.current?.focus();
    }

    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, onClose, anchorRef]);

  useEffect(() => {
    if (!open || !mobile) return;

    return lockBodyScroll();
  }, [open, mobile]);

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Tab') {
      event.preventDefault();
      onClose();
      anchorRef.current?.focus();
    }
  }

  if (!open || typeof document === 'undefined') return null;

  if (mobile) {
    return createPortal(
      <div
        className="fixed inset-x-0 z-[80] flex animate-fade-in items-end bg-black/50"
        style={
          visibleArea
            ? { top: visibleArea.top, height: visibleArea.height }
            : { top: 0, bottom: 0 }
        }
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onKeyDown={handleKeyDown}
          style={
            visibleArea
              ? { maxHeight: Math.round(visibleArea.height * 0.92) }
              : undefined
          }
          className={cn(
            'flex w-full animate-sheet-up flex-col rounded-t-xl',
            !visibleArea && 'max-h-[85dvh]',
            'border border-b-0 border-line bg-surface shadow-xl outline-none',
            'pb-[env(safe-area-inset-bottom)]',
          )}
        >
          <div className="flex shrink-0 flex-col items-center px-4 pt-2">
            <div
              aria-hidden="true"
              className="mb-2 h-1.5 w-10 rounded-full bg-line"
            />
            <div className="flex min-h-12 w-full items-center justify-between gap-3 border-b border-line pb-2">
              <h2 className="text-base font-semibold text-ink">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('common.close')}
                className="inline-flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-neutral-soft hover:text-ink"
              >
                <X size={19} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-label={title}
      style={style}
      onKeyDown={handleKeyDown}
      className={cn(
        'z-[80] flex flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-lg',
        className,
      )}
    >
      {children}
    </div>,
    document.body,
  );
}
