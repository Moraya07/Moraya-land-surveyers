import { Link } from 'react-router-dom';

import { Logo } from '../../components/Logo';
import { useT } from '../../i18n';

export function LandingPage() {
  const { t } = useT();

  return (
    <div className="flex min-h-[100dvh] flex-col bg-page px-5">
      <header className="mx-auto flex w-full max-w-[1180px] flex-col items-center gap-3 pt-[calc(var(--safe-top)+2rem)] sm:pt-10 lg:flex-row lg:justify-between lg:gap-6">
        <div className="flex flex-col items-center gap-3 text-center lg:flex-row lg:text-left">
          <Logo size={48} />

          <span className="text-sm font-semibold tracking-[0.12em] text-ink">
            MORAYA LAND SURVEYORS
          </span>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center pb-20">
        <Link
          to="/login"
          className="landing-login-button"
          aria-label={t('landing.employeeLogin')}
        >
          {t('landing.employeeLogin')}
        </Link>
      </main>
    </div>
  );
}