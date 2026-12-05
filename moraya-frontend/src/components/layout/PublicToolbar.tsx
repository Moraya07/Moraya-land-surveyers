import { Moon, Sun } from 'lucide-react';

import { useT } from '../../i18n';
import { useTheme } from '../../theme/ThemeProvider';

/** Language and theme switches for pages shown before sign-in. */
export function PublicToolbar() {
  const { t, lang, setLang } = useT();
  const { theme, toggle } = useTheme();

  return (
    <div className="flex items-center gap-2">
      <div
        className="inline-flex items-center rounded-lg border border-line bg-surface p-1"
        aria-label={t('common.language')}
        role="group"
      >
        <button
          type="button"
          onClick={() => setLang('en')}
          aria-pressed={lang === 'en'}
          className={`touch rounded-md px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            lang === 'en'
              ? 'bg-neutral-soft text-ink'
              : 'text-muted hover:text-ink'
          }`}
          style={{ minHeight: 36 }}
        >
          EN
        </button>

        <button
          type="button"
          onClick={() => setLang('mr')}
          aria-pressed={lang === 'mr'}
          className={`touch rounded-md px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            lang === 'mr'
              ? 'bg-neutral-soft text-ink'
              : 'text-muted hover:text-ink'
          }`}
          style={{ minHeight: 36 }}
        >
          मराठी
        </button>
      </div>

      <button
        type="button"
        onClick={toggle}
        className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface text-muted hover:bg-neutral-soft hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        aria-label={theme === 'dark' ? t('common.light') : t('common.dark')}
        title={theme === 'dark' ? t('common.light') : t('common.dark')}
      >
        {theme === 'dark' ? (
          <Sun className="h-[18px] w-[18px]" aria-hidden="true" />
        ) : (
          <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
