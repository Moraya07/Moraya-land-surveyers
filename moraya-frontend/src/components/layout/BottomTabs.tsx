import { NavLink } from 'react-router-dom';
import { MoreHorizontal } from 'lucide-react';

import { useT } from '../../i18n';
import { cn } from '../../lib/cn';

import type { NavItem } from './nav';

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

  const visibilityClass =
    breakpoint === 'lg' ? 'lg:hidden' : 'xl:hidden';

  return (
    <nav
      aria-label="Mobile navigation"
      className={cn(
        'no-print print:hidden fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[var(--safe-bottom)]',
        visibilityClass,
      )}
    >
      <div className="mx-auto grid min-h-[60px] max-w-xl grid-cols-4 items-center px-2">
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
                  'relative flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-md text-[11px] font-medium',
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
                      'relative inline-flex items-center justify-center',
                      raised
                        ? 'h-14 w-14 rounded-full bg-primary text-white'
                        : 'h-7 w-7',
                    )}
                  >
                    <Icon
                      size={raised ? 24 : 20}
                      aria-hidden="true"
                    />

                    {item.key === 'nav.approvals' &&
                      badgeCount > 0 && (
                        <span className="absolute -right-2 -top-1 min-w-5 rounded-full bg-warn px-1.5 py-0.5 text-center text-[10px] font-bold text-white">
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
          className="flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-md text-[11px] font-medium text-muted hover:text-ink"
        >
          <MoreHorizontal size={22} aria-hidden="true" />
          <span>{t('nav.more')}</span>
        </button>
      </div>
    </nav>
  );
}