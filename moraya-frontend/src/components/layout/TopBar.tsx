import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { Link, useLocation } from 'react-router-dom';
import { ChevronLeft, Moon, Sun } from 'lucide-react';

import { api } from '../../api/client';
import { useAuth } from '../../api/session';
import type { Me } from '../../api/types';

import { useT } from '../../i18n';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/ThemeProvider';

import { Avatar } from '../data/Avatar';
import { Logo } from '../Logo';
import { SegmentedControl } from '../ui/fields/SegmentedControl';

/**
 * Page chrome shared between the page content and the app bar.
 *
 * `title` is shown in the mobile app bar. `backTo` marks a page as a
 * "stack" screen (details, forms): the app bar shows a back button and
 * the bottom tab bar is hidden, like a native app.
 */
export interface PageChrome {
  title: string;
  backTo: string | undefined;
}

type ChromeSetter = (patch: Partial<PageChrome>) => void;

const EMPTY_CHROME: PageChrome = { title: '', backTo: undefined };

const PageChromeContext = createContext<PageChrome>(EMPTY_CHROME);
const SetPageChromeContext = createContext<ChromeSetter | null>(null);

export function PageTitleProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [chrome, setChrome] = useState<PageChrome>(EMPTY_CHROME);

  const update = useMemo<ChromeSetter>(
    () => (patch) =>
      setChrome((current) => {
        const next = { ...current, ...patch };

        return next.title === current.title &&
          next.backTo === current.backTo
          ? current
          : next;
      }),
    [],
  );

  return (
    <SetPageChromeContext.Provider value={update}>
      <PageChromeContext.Provider value={chrome}>
        {children}
      </PageChromeContext.Provider>
    </SetPageChromeContext.Provider>
  );
}

/** Read the current page chrome (title / back target). */
export function usePageChrome(): PageChrome {
  return useContext(PageChromeContext);
}

export function usePageTitle(title: string): void {
  const update = useContext(SetPageChromeContext);

  useEffect(() => {
    if (!update) return;

    update({ title });

    return () => {
      update({ title: '' });
    };
  }, [update, title]);
}

/** Register the page as a stack screen with a back target. */
export function usePageBack(backTo: string | undefined): void {
  const update = useContext(SetPageChromeContext);

  useEffect(() => {
    if (!update) return;

    update({ backTo });

    return () => {
      update({ backTo: undefined });
    };
  }, [update, backTo]);
}

export interface StackRoute {
  /** True for detail / form screens (no tab bar, back button in app bar). */
  isStack: boolean;
  /** Where the back button goes. */
  backTo: string | undefined;
}

/**
 * Decides whether the current screen is a "stack" screen.
 *
 * A page can declare it explicitly with `PageHeader backTo`. Otherwise
 * any route deeper than `/<area>/<section>` (for example
 * `/admin/employees/12`) is treated as a stack screen whose parent path
 * is the back target, so the layout stays stable while data is loading.
 */
export function useStackRoute(): StackRoute {
  const { backTo } = usePageChrome();
  const { pathname } = useLocation();

  const segments = pathname.split('/').filter(Boolean);
  const parent =
    segments.length > 2
      ? `/${segments.slice(0, -1).join('/')}`
      : undefined;

  const resolved = backTo ?? parent;

  return { isStack: Boolean(resolved), backTo: resolved };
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

  const { title } = usePageChrome();
  const { backTo } = useStackRoute();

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
    <header
      className={cn(
        'no-print print:hidden sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-line bg-surface px-2 sm:px-5 lg:bg-surface/85 lg:px-10',
        // Mobile: native app bar with safe-area support.
        'min-h-[var(--topbar-offset)] pt-[var(--safe-top)] max-lg:border-transparent max-lg:bg-page/90 max-lg:backdrop-blur-xl',
        // Desktop: unchanged bar height.
        'lg:min-h-[72px] lg:pt-0',
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1 lg:gap-0">
        {backTo ? (
          <Link
            to={backTo}
            aria-label={t('common.back')}
            className="press mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink lg:hidden"
          >
            <ChevronLeft size={22} aria-hidden="true" />
          </Link>
        ) : (
          <Link
            to={homePath}
            aria-label="Moraya home"
            className="mr-2 flex shrink-0 items-center pl-2 lg:hidden"
          >
            <Logo size={32} />
          </Link>
        )}

        {title && (
          <h1 className="min-w-0 truncate text-lg font-bold leading-7 tracking-tight text-ink lg:hidden">
            {title}
          </h1>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-3">
        {/* Phones: one compact button on tab screens, so titles keep their room. */}
        {!backTo && (
          <button
            type="button"
            onClick={() => changeLanguage(lang === 'en' ? 'mr' : 'en')}
            disabled={savingPreference}
            aria-label={t('common.language')}
            className="press inline-flex h-9 min-w-9 items-center justify-center rounded-full border border-line bg-surface px-3 text-xs font-bold text-ink sm:hidden"
          >
            {lang === 'en' ? 'मराठी' : 'EN'}
          </button>
        )}

        <div className="hidden sm:block">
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
          className="touch hidden h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-neutral-soft hover:text-ink disabled:opacity-50 sm:inline-flex"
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
          className="press touch inline-flex h-11 items-center gap-2.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:rounded-lg lg:border lg:border-line lg:bg-surface lg:pl-1.5 lg:pr-4 lg:hover:bg-neutral-soft"
        >
          <Avatar
            name={user?.name ?? ''}
            employeeId={user?.employeeId}
            photoVersion={user?.photoUpdatedAt}
            size={34}
          />

          <span className="hidden max-w-[160px] truncate text-sm font-semibold text-ink lg:block">
            {user?.name ?? ''}
          </span>
        </Link>
      </div>
    </header>
  );
}
