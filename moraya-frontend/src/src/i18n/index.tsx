import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type Language = 'en' | 'mr';
export type TranslationVars = Record<string, string | number>;

type Dictionary = Record<string, string>;

interface I18nContextValue {
  lang: Language;
  setLang: (language: Language) => void;
  t: (key: string, vars?: TranslationVars) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

const enModules = import.meta.glob('./en/*.ts', {
  eager: true,
}) as Record<string, { default?: Dictionary }>;

const mrModules = import.meta.glob('./mr/*.ts', {
  eager: true,
}) as Record<string, { default?: Dictionary }>;

function collectDictionary(
  modules: Record<string, { default?: Dictionary }>,
): Dictionary {
  return Object.values(modules).reduce<Dictionary>((dictionary, module) => {
    if (module.default) Object.assign(dictionary, module.default);
    return dictionary;
  }, {});
}

const dictionaries: Record<Language, Dictionary> = {
  en: collectDictionary(enModules),
  mr: collectDictionary(mrModules),
};

function getInitialLanguage(): Language {
  try {
    const saved = window.localStorage.getItem('moraya.lang');
    if (saved === 'en' || saved === 'mr') return saved;
  } catch {
    // Fall back to English when storage is unavailable.
  }
  return 'en';
}

function translate(
  key: string,
  language: Language,
  vars?: TranslationVars,
): string {
  const template =
    dictionaries[language][key] ?? dictionaries.en[key] ?? key;

  if (!vars) return template;

  return template.replace(/\{([^{}]+)\}/g, (placeholder, name: string) => {
    const value = vars[name];
    return value === undefined ? placeholder : String(value);
  });
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(getInitialLanguage);

  const setLang = useCallback((language: Language) => {
    setLangState(language);

    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }

    try {
      window.localStorage.setItem('moraya.lang', language);
    } catch {
      // Language remains active for the current session.
    }
  }, []);

  const t = useCallback(
    (key: string, vars?: TranslationVars) => translate(key, lang, vars),
    [lang],
  );

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useT(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useT must be used within an I18nProvider.');
  }
  return context;
}
