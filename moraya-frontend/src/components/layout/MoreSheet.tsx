import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, Moon, Sun } from 'lucide-react';

import { api } from '../../api/client';
import { useAuth } from '../../api/session';
import type { Me } from '../../api/types';

import { useT } from '../../i18n';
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
        <div className="flex flex-col gap-1">
          {items.map((item) => {
            const Icon = item.icon;

            return (
              <Link
                key={item.key}
                to={item.path}
                onClick={onClose}
                className="touch flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-ink hover:bg-neutral-soft"
              >
                <Icon size={18} aria-hidden="true" />
                <span>{t(item.key)}</span>
              </Link>
            );
          })}

          {!hasProfile && (
            <Link
              to={profilePath}
              onClick={onClose}
              className="touch flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-ink hover:bg-neutral-soft"
            >
              <span>{t('nav.profile')}</span>
            </Link>
          )}
        </div>

        <div className="my-4 border-t border-line" />

        <div className="flex flex-col gap-3">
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

          <button
            type="button"
            onClick={changeTheme}
            disabled={saving}
            className="touch flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-ink hover:bg-neutral-soft disabled:opacity-50"
          >
            {theme === 'light' ? (
              <Moon size={18} aria-hidden="true" />
            ) : (
              <Sun size={18} aria-hidden="true" />
            )}

            <span>
              {t('common.theme')}: {t(`common.${theme}`)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="touch flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-bad hover:bg-bad-soft"
          >
            <LogOut size={18} aria-hidden="true" />
            {t('common.signOut')}
          </button>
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