import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { LogOut, MoreHorizontal } from 'lucide-react';

import { useAuth } from '../../api/session';
import { useT } from '../../i18n';
import { cn } from '../../lib/cn';
import { APP_BUILD, APP_VERSION } from '../../lib/pwaUpdate';

import { Avatar } from '../data/Avatar';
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

const GROUPS: { key: string; members: string[] }[] = [
  {
    key: 'nav.group.overview',
    members: ['nav.home', 'nav.approvals'],
  },
  {
    key: 'nav.group.operations',
    members: ['nav.work', 'nav.addWork', 'nav.employees', 'nav.sites'],
  },
  {
    key: 'nav.group.finance',
    members: [
      'nav.expenses',
      'nav.income',
      'nav.billing',
      'nav.salary',
      'nav.reports',
    ],
  },
  {
    key: 'nav.group.admin',
    members: ['nav.users', 'nav.audit', 'nav.settings'],
  },
  {
    key: 'nav.group.work',
    members: [
      'nav.addWork',
      'nav.myWork',
      'nav.changesRequested',
      'nav.mySites',
    ],
  },
  {
    key: 'nav.group.money',
    members: ['nav.myExpenses', 'nav.mySalary'],
  },
  {
    key: 'nav.group.account',
    members: ['nav.profile'],
  },
];

function buildGroups(items: NavItem[]) {
  const used = new Set<string>();
  const result: { key: string; items: NavItem[] }[] = [];

  // "Add Work" is listed in both the admin ("Operations") and the worker
  // ("Work") groups. Each side shows it once, in its own group.
  const adminSide = items.some((item) =>
    item.path.startsWith('/admin'),
  );

  for (const group of GROUPS) {
    const list = items.filter(
      (item) =>
        group.members.includes(item.key) &&
        !used.has(item.key) &&
        !(
          item.key === 'nav.addWork' &&
          group.key ===
            (adminSide ? 'nav.group.work' : 'nav.group.operations')
        ),
    );
    list.forEach((item) => used.add(item.key));

    if (list.length > 0) result.push({ key: group.key, items: list });
  }

  const rest = items.filter((item) => !used.has(item.key));
  if (rest.length > 0) result.push({ key: '', items: rest });

  return result;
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
  const { logout, user } = useAuth();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const visibilityClass =
    breakpoint === 'lg' ? 'lg:flex' : 'xl:flex';

  const groups = buildGroups(items);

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
          'no-print print:hidden fixed inset-y-0 left-0 z-40 hidden w-[256px] flex-col border-r border-line bg-surface',
          visibilityClass,
        )}
      >
        <div className="flex h-[72px] shrink-0 items-center px-5">
          <Link
            to={homePath}
            aria-label="Moraya home"
            className="min-w-0"
          >
            <LogoWithName size={36} />
          </Link>
        </div>

        <nav
          aria-label="Main navigation"
          className="flex-1 overflow-y-auto px-3 pb-4"
        >
          <div className="flex flex-col gap-5">
            {groups.map((group) => (
              <div key={group.key || 'rest'}>
                {group.key && groups.length > 1 && (
                  <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted/80">
                    {t(group.key)}
                  </p>
                )}

                <div className="flex flex-col gap-0.5">
                  {group.items.map((item) => {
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
                          size={19}
                          className="shrink-0"
                          aria-hidden="true"
                        />

                        <span className="min-w-0 flex-1 truncate">
                          {t(item.key)}
                        </span>

                        {item.key === 'nav.approvals' &&
                          badgeCount > 0 && (
                            <span className="min-w-5 rounded-full bg-primary px-1.5 py-0.5 text-center text-[11px] font-semibold text-white">
                              {badgeCount > 99 ? '99+' : badgeCount}
                            </span>
                          )}
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            ))}

            {showMore && (
              <button
                type="button"
                onClick={onMore}
                className="flex min-h-11 items-center gap-3 rounded-md px-3 text-left text-sm font-medium text-muted hover:bg-neutral-soft hover:text-ink"
              >
                <MoreHorizontal size={19} aria-hidden="true" />
                <span>{t('nav.more')}</span>
              </button>
            )}
          </div>
        </nav>

        <div className="shrink-0 border-t border-line p-3">
          <div className="flex items-center gap-3 rounded-lg bg-page px-3 py-2.5">
            <Avatar
              name={user?.name ?? ''}
              employeeId={user?.employeeId}
              photoVersion={user?.photoUpdatedAt}
              size={36}
            />

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">
                {user?.name ?? ''}
              </p>
              <p
                className="truncate text-xs text-muted"
                title={APP_BUILD}
              >
                v{APP_VERSION}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              aria-label={t('common.signOut')}
              title={t('common.signOut')}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted hover:bg-neutral-soft hover:text-bad"
            >
              <LogOut size={18} aria-hidden="true" />
            </button>
          </div>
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
