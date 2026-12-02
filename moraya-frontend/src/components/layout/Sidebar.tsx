import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { LogOut, MoreHorizontal } from 'lucide-react';

import { useAuth } from '../../api/session';
import { useT } from '../../i18n';
import { cn } from '../../lib/cn';

import { LogoWithName } from '../Logo';
import { ConfirmDialog } from '../ui/ConfirmDialog';

import type { NavItem } from './nav';

interface SidebarProps {
  items: NavItem[];
  homePath: string;
  badgeCount?: number;
  showMore?: boolean;
  onMore?: () => void;
  breakpoint?: 'lg' | 'xl';
}

export function Sidebar({
  items,
  homePath,
  badgeCount = 0,
  showMore = false,
  onMore,
  breakpoint = 'lg',
}: SidebarProps) {
  const { t } = useT();
  const { logout } = useAuth();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const visibilityClass =
    breakpoint === 'lg' ? 'lg:flex' : 'xl:flex';

  async function handleLogout() {
    setLoggingOut(true);

    try {
      await logout();
    } finally {
      setLoggingOut(false);
      setConfirmOpen(false);
    }
  }

  return (
    <>
      <aside
        className={cn(
          'no-print print:hidden fixed inset-y-0 left-0 z-40 hidden w-[240px] flex-col border-r border-line bg-surface',
          visibilityClass,
        )}
      >
        <div className="flex h-16 shrink-0 items-center border-b border-line px-5">
          <Link
            to={homePath}
            aria-label="Moraya home"
            className="min-w-0"
          >
            <LogoWithName size={34} />
          </Link>
        </div>

        <nav
          aria-label="Main navigation"
          className="flex-1 overflow-y-auto px-3 py-4"
        >
          <div className="flex flex-col gap-1">
            {items.map((item) => {
              const Icon = item.icon;

              return (
                <NavLink
                  key={item.key}
                  to={item.path}
                  end={item.path === homePath}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary-soft text-primary'
                        : 'text-muted hover:bg-neutral-soft hover:text-ink',
                    )
                  }
                >
                  <Icon
                    size={18}
                    className="shrink-0"
                    aria-hidden="true"
                  />

                  <span className="min-w-0 flex-1 truncate">
                    {t(item.key)}
                  </span>

                  {item.key === 'nav.approvals' &&
                    badgeCount > 0 && (
                      <span className="min-w-5 rounded-full bg-warn-soft px-1.5 py-0.5 text-center text-[11px] font-semibold text-warn">
                        {badgeCount > 99 ? '99+' : badgeCount}
                      </span>
                    )}
                </NavLink>
              );
            })}

            {showMore && (
              <button
                type="button"
                onClick={onMore}
                className="flex min-h-11 items-center gap-3 rounded-md px-3 text-left text-sm font-medium text-muted hover:bg-neutral-soft hover:text-ink"
              >
                <MoreHorizontal size={18} aria-hidden="true" />
                <span>{t('nav.more')}</span>
              </button>
            )}
          </div>
        </nav>

        <div className="shrink-0 border-t border-line p-3">
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-sm font-medium text-muted hover:bg-neutral-soft hover:text-bad"
          >
            <LogOut size={18} aria-hidden="true" />
            {t('common.signOut')}
          </button>
        </div>
      </aside>

      <ConfirmDialog
        open={confirmOpen}
        title={t('common.signOut')}
        message={t('nav.signOutConfirm')}
        confirmLabel={t('common.signOut')}
        danger
        loading={loggingOut}
        onConfirm={() => void handleLogout()}
        onClose={() => setConfirmOpen(false)}
      />
    </>
  );
}