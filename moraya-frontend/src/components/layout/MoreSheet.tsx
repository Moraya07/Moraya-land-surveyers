import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogOut, Moon, Sun, UserRound } from 'lucide-react';

import { api } from '../../api/client';
import { useAuth } from '../../api/session';
import type { Me } from '../../api/types';

import { useT } from '../../i18n';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/ThemeProvider';

import type { NavItem } from './nav';

import { BottomSheet } from '../ui/BottomSheet';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { SegmentedControl } from '../ui/fields/SegmentedControl';

interface MoreSheetProps {
  open: boolean;
  onClose: () => void;
  items: NavItem[];
  profilePath: string;
}

export function MoreSheet({
  open,
  onClose,
  items,
  profilePath,
}: MoreSheetProps) {
  const { t, lang, setLang } = useT();
  const { theme, toggle } = useTheme();
  const { logout, refreshMe } = useAuth();
  const { pathname } = useLocation();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function updatePreference(
    preference: Partial<Me['preferences']>,
  ) {
    setSaving(true);

    try {
      await api.patch<Me>('/me', preference);
    } catch {
      // Keep the preference applied locally.
    }

    try {
      await refreshMe();
    } catch {
      // A failed refresh must not block the interface.
    } finally {
      setSaving(false);
    }
  }

  function changeLanguage(value: string) {
    if (value !== 'en' && value !== 'mr') return;
    if (value === lang) return;

    setLang(value);
    void updatePreference({ language: value });
  }

  function changeTheme() {
    const next = theme === 'light' ? 'dark' : 'light';

    toggle();
    void updatePreference({ theme: next });
  }

  async function handleLogout() {
    setLoggingOut(true);

    try {
      await logout();
    } finally {
      setLoggingOut(false);
      setConfirmOpen(false);
      onClose();
    }
  }

  const hasProfile = items.some(
    (item) => item.key === 'nav.profile',
  );

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title={t('nav.more')}
      >
        {/* App-launcher style grid of the remaining sections. */}
        <div className="grid grid-cols-3 gap-2.5">
          {items.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.path ||
              pathname.startsWith(`${item.path}/`);

            return (
              <Link
                key={item.key}
                to={item.path}
                onClick={onClose}
                className={cn(
                  'press flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-xl border px-2 py-3 text-center text-xs font-medium',
                  active
                    ? 'border-primary/40 bg-primary/10 text-primary'
                    : 'border-transparent bg-page text-ink',
                )}
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-primary shadow-sm">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <span className="line-clamp-2 break-words leading-tight">
                  {t(item.key)}
                </span>
              </Link>
            );
          })}

          {!hasProfile && (
            <Link
              to={profilePath}
              onClick={onClose}
              className={cn(
                'press flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-xl border px-2 py-3 text-center text-xs font-medium',
                pathname === profilePath
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-transparent bg-page text-ink',
              )}
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-primary shadow-sm">
                <UserRound size={22} aria-hidden="true" />
              </span>
              <span className="line-clamp-2 break-words leading-tight">
                {t('nav.profile')}
              </span>
            </Link>
          )}
        </div>

        <div className="mt-5 flex flex-col gap-3">
          <div>
            <p className="mb-2 text-xs font-semibold text-muted">
              {t('common.language')}
            </p>

            <SegmentedControl
              value={lang}
              onChange={changeLanguage}
              disabled={saving}
              ariaLabel={t('common.language')}
              options={[
                { value: 'en', label: 'English' },
                { value: 'mr', label: 'मराठी' },
              ]}
            />
          </div>

          <div className="overflow-hidden rounded-xl border border-line">
            <button
              type="button"
              onClick={changeTheme}
              disabled={saving}
              className="press touch flex w-full items-center gap-3 px-4 text-left text-sm font-medium text-ink disabled:opacity-50"
            >
              {theme === 'light' ? (
                <Moon size={19} aria-hidden="true" />
              ) : (
                <Sun size={19} aria-hidden="true" />
              )}

              <span>
                {t('common.theme')}: {t(`common.${theme}`)}
              </span>
            </button>

            <div className="border-t border-line" />

            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="press touch flex w-full items-center gap-3 px-4 text-left text-sm font-medium text-bad"
            >
              <LogOut size={19} aria-hidden="true" />
              {t('common.signOut')}
            </button>
          </div>
        </div>
      </BottomSheet>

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