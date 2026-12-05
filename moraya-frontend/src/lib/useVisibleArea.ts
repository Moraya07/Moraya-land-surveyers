import { useEffect, useState } from 'react';

export interface VisibleArea {
  top: number;
  height: number;
}

/**
 * The part of the screen the person can actually see.
 *
 * On phones the on-screen keyboard is drawn over the page without resizing
 * it, so `fixed` sheets pinned to the bottom end up hidden behind it.
 * visualViewport shrinks when the keyboard opens, so sheets are sized and
 * placed from it instead. Returns null when it is not needed or supported.
 */
export function useVisibleArea(enabled: boolean): VisibleArea | null {
  const [area, setArea] = useState<VisibleArea | null>(null);

  useEffect(() => {
    const viewport =
      typeof window === 'undefined' ? undefined : window.visualViewport;

    if (!enabled || !viewport) {
      setArea(null);
      return;
    }

    const update = () =>
      setArea({
        top: Math.round(viewport.offsetTop),
        height: Math.round(viewport.height),
      });

    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);

    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, [enabled]);

  return area;
}
