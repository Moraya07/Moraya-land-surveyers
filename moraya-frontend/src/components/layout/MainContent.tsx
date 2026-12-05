import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';

import { ensureBodyScrollable } from '../../lib/scrollLock';

import { cn } from '../../lib/cn';

import { useStackRoute } from './TopBar';

interface MainContentProps {
  /** Breakpoint at which the sidebar replaces the bottom tab bar. */
  breakpoint?: 'lg' | 'xl';
}

/**
 * Scrolling page area. Reserves room for the bottom tab bar on tab
 * screens and for the home indicator on stack screens.
 */
export function MainContent({ breakpoint = 'lg' }: MainContentProps) {
  const { isStack } = useStackRoute();
  const { pathname } = useLocation();

  // A new screen must always be scrollable.
  useEffect(() => {
    ensureBodyScrollable();
  }, [pathname]);

  return (
    <main
      data-stack={isStack}
      className={cn(
        'mx-auto min-h-[calc(100dvh-var(--topbar-offset))] w-full max-w-[1280px] xl:max-w-[1400px] lg:px-10 lg:py-8 px-4 py-4 sm:px-6 sm:py-5 print:ml-0 print:max-w-none print:p-0',
        isStack
          ? 'pb-[calc(1.5rem+var(--safe-bottom))]'
          : 'pb-[calc(var(--tabbar-h)+1.5rem+var(--safe-bottom))]',
        breakpoint === 'lg' ? 'lg:pb-6' : 'xl:pb-6',
      )}
    >
      {/* Opacity-only fade on route change; no transform, so fixed bars stay put. */}
      <div key={pathname} className="animate-fade-in">
        <Outlet />
      </div>
    </main>
  );
}
