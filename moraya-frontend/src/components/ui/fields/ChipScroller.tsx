import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { cn } from '../../../lib/cn';

export interface ChipScrollerProps {
  children: ReactNode;
  className?: string;
}

/**
 * Horizontal row of filter chips for phones.
 *
 * - No scrollbar; swipe to move.
 * - Runs edge to edge, so chips slide under the screen edge.
 * - Edges fade out where more chips are hidden.
 * - The selected chip is scrolled into view.
 */
export function ChipScroller({ children, className }: ChipScrollerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const lastActiveRef = useRef<HTMLElement | null>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const update = useCallback(() => {
    const element = ref.current;

    if (!element) return;

    const left = element.scrollLeft > 4;
    const right =
      element.scrollLeft + element.clientWidth < element.scrollWidth - 4;

    setEdges((current) =>
      current.left === left && current.right === right
        ? current
        : { left, right },
    );
  }, []);

  useEffect(() => {
    const element = ref.current;

    if (!element) return;

    update();

    const active = element.querySelector<HTMLElement>(
      '[aria-checked="true"], [aria-selected="true"]',
    );

    if (active && active !== lastActiveRef.current) {
      lastActiveRef.current = active;
      element.scrollTo({
        left: active.offsetLeft - (element.clientWidth - active.offsetWidth) / 2,
        behavior: 'smooth',
      });
    }
  });

  useEffect(() => {
    window.addEventListener('resize', update);

    return () => window.removeEventListener('resize', update);
  }, [update]);

  const fade = 28;
  const mask = `linear-gradient(to right, ${
    edges.left ? 'transparent 0' : '#000 0'
  }, #000 ${fade}px, #000 calc(100% - ${fade}px), ${
    edges.right ? 'transparent 100%' : '#000 100%'
  })`;

  return (
    <div
      ref={ref}
      onScroll={update}
      style={{ WebkitMaskImage: mask, maskImage: mask }}
      className={cn(
        'no-scrollbar min-w-0 overflow-x-auto overscroll-x-contain',
        'max-lg:-mx-4 max-lg:px-4',
        className,
      )}
    >
      <div className="min-w-max py-0.5">{children}</div>
    </div>
  );
}
