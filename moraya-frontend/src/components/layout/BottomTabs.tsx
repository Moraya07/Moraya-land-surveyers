import { NavLink } from 'react-router-dom';
import { MoreHorizontal } from 'lucide-react';

import { useT } from '../../i18n';
import { cn } from '../../lib/cn';

import type { NavItem } from './nav';
import { useStackRoute } from './TopBar';

interface BottomTabsProps {
  items: NavItem[];
  homePath: string;
  badgeCount?: number;
  raisedKey?: string;
  onMore: () => void;
  breakpoint?: 'lg' | 'xl';
}

export function BottomTabs({
  items,
  homePath,
  badgeCount = 0,
  raisedKey,
  onMore,
  breakpoint = 'lg',
}: BottomTabsProps) {
  const { t } = useT();
  const { isStack } = useStackRoute();

  // Detail and form screens behave like pushed screens in a native app:
  // no tab bar, the app bar's back button is used instead.
  if (isStack) return null;

  const visibilityClass =
    breakpoint === 'lg' ? 'lg:hidden' : 'xl:hidden';

  return (
    <nav
      aria-label="Mobile navigation"
      className={cn(
        'no-print print:hidden fixed inset-x-0 bottom-0 z-40 rounded-t-[22px] border-t border-line bg-surface/95 pb-[var(--safe-bottom)] shadow-[0_-6px_24px_rgb(16_20_24/0.07)] backdrop-blur-xl',
        visibilityClass,
      )}
    >
      <div
        className="mx-auto grid min-h-[var(--tabbar-h)] max-w-xl items-center px-2"
        style={{
          gridTemplateColumns: `repeat(${items.length + 1}, minmax(0, 1fr))`,
        }}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const raised = item.key === raisedKey;

          return (
            <NavLink
              key={item.key}
              to={item.path}
              end={item.path === homePath}
              aria-label={t(item.key)}
              className={({ isActive }) =>
                cn(
                  'press relative flex min-h-[60px] flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium',
                  raised && '-mt-5',
                  isActive
                    ? 'text-primary'
                    : 'text-muted hover:text-ink',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'relative inline-flex items-center justify-center transition-colors',
                      raised
                        ? 'h-14 w-14 rounded-full bg-primary text-white shadow-[0_10px_24px_rgb(var(--primary-rgb)/0.45)] ring-4 ring-surface'
                        : 'h-8 w-14 rounded-full',
                      !raised && isActive && 'bg-primary/10',
                    )}
                  >
                    <Icon
                      size={raised ? 26 : 22}
                      strokeWidth={isActive && !raised ? 2.4 : 2}
                      aria-hidden="true"
                    />

                    {item.key === 'nav.approvals' &&
                      badgeCount > 0 && (
                        <span className="absolute right-1 top-0 min-w-5 rounded-full bg-primary px-1.5 py-0.5 text-center text-[10px] font-bold leading-none text-white">
                          {badgeCount > 99 ? '99+' : badgeCount}
                        </span>
                      )}
                  </span>

                  <span
                    className={cn(
                      'max-w-full truncate px-1',
                      raised && 'mt-0.5',
                      isActive && 'font-semibold',
                    )}
                  >
                    {t(item.key)}
                  </span>
                </>
              )}
            </NavLink>
          );
        })}

        <button
          type="button"
          onClick={onMore}
          className="press flex min-h-[58px] flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium text-muted hover:text-ink"
        >
          <span className="inline-flex h-8 w-14 items-center justify-center rounded-full">
            <MoreHorizontal size={22} aria-hidden="true" />
          </span>
          <span>{t('nav.more')}</span>
        </button>
      </div>
    </nav>
  );
}
