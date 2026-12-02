import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from 'react';

import { Link } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';

import { api } from '../../api/client';
import { useAuth } from '../../api/session';
import type { Me } from '../../api/types';

import { useT } from '../../i18n';
import { useTheme } from '../../theme/ThemeProvider';

import { Avatar } from '../Avatar';
import { Logo } from '../Logo';
import { SegmentedControl } from '../ui/fields/SegmentedControl';

const PageTitleContext = createContext<string>('');

const SetPageTitleContext =
  createContext<Dispatch<SetStateAction<string>> | null>(null);

export function PageTitleProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [title, setTitle] = useState('');

  return (
    <SetPageTitleContext.Provider value={setTitle}>
      <PageTitleContext.Provider value={title}>
        {children}
      </PageTitleContext.Provider>
    </SetPageTitleContext.Provider>
  );
}

export function usePageTitle(title: string): void {
  const setTitle = useContext(SetPageTitleContext);

  useEffect(() => {
    if (!setTitle) return;

    setTitle(title);

    return () => {
      setTitle('');
    };
  }, [setTitle, title]);
}

interface TopBarProps {
  profilePath: string;
  homePath: string;
}

export function TopBar({
  profilePath,
  homePath,
}: TopBarProps) {
  const { user, refreshMe } = useAuth();

  const { t, lang, setLang } = useT();
  const { theme, toggle } = useTheme();

  const pageTitle = useContext(PageTitleContext);

  const [savingPreference, setSavingPreference] =
    useState(false);

  async function savePreference(
    preference: Partial<Me['preferences']>,
  ) {
    setSavingPreference(true);

    try {
      await api.patch<Me>('/me', preference);
    } catch {
      // Preserve the immediate local preference.
    }

    try {
      await refreshMe();
    } catch {
      // Preference switching must remain usable.
    } finally {
      setSavingPreference(false);
    }
  }

  function changeLanguage(value: string) {
    if (value !== 'en' && value !== 'mr') return;
    if (value === lang) return;

    setLang(value);
    void savePreference({ language: value });
  }

  function changeTheme() {
    const next = theme === 'light' ? 'dark' : 'light';

    toggle();
    void savePreference({ theme: next });
  }

  return (
    <header className="no-print print:hidden sticky top-0 z-30 flex min-h-16 items-center justify-between gap-3 border-b border-line bg-surface px-3 sm:px-5">
      <div className="flex min-w-0 flex-1 items-center">
        <Link
          to={homePath}
          aria-label="Moraya home"
          className="flex items-center lg:hidden"
        >
          <Logo size={35} />
        </Link>

        <h1 className="hidden min-w-0 truncate text-base font-semibold text-ink lg:block">
          {pageTitle}
        </h1>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <div className="w-[108px] sm:w-[120px]">
          <SegmentedControl
            value={lang}
            onChange={changeLanguage}
            disabled={savingPreference}
            ariaLabel={t('common.language')}
            options={[
              { value: 'en', label: 'EN' },
              { value: 'mr', label: 'MR' },
            ]}
          />
        </div>

        <button
          type="button"
          onClick={changeTheme}
          disabled={savingPreference}
          aria-label={t('common.theme')}
          title={t('common.theme')}
          className="touch inline-flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-neutral-soft hover:text-ink disabled:opacity-50"
        >
          {theme === 'light' ? (
            <Moon size={19} aria-hidden="true" />
          ) : (
            <Sun size={19} aria-hidden="true" />
          )}
        </button>

        <Link
          to={profilePath}
          aria-label={t('nav.profile')}
          title={t('nav.profile')}
          className="touch inline-flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Avatar
            name={user?.name ?? ''}
            size={34}
          />
        </Link>
      </div>
    </header>
  );
}