let lockCount = 0;
let savedOverflow = '';

/**
 * Stops the page behind a dialog or sheet from scrolling.
 *
 * Locks are counted, so several can be open at once (a date picker inside
 * a filter sheet, say) and close in any order. The page only scrolls
 * again once the last one is released.
 */
export function lockBodyScroll(): () => void {
  if (typeof document === 'undefined') return () => undefined;

  if (lockCount === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }

  lockCount += 1;

  let released = false;

  return () => {
    if (released) return;

    released = true;
    lockCount = Math.max(0, lockCount - 1);

    if (lockCount === 0) {
      document.body.style.overflow = savedOverflow;
    }
  };
}

/** Safety net: clears a leftover lock when nothing is actually open. */
export function ensureBodyScrollable(): void {
  if (typeof document === 'undefined') return;

  if (lockCount === 0 && document.body.style.overflow === 'hidden') {
    document.body.style.overflow = '';
  }
}
