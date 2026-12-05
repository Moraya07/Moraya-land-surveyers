import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Banknote,
  Briefcase,
  FileText,
  MapPin,
  Receipt,
} from 'lucide-react';

import { Logo } from '../../components/Logo';
import { PublicToolbar } from '../../components/layout/PublicToolbar';
import { useT } from '../../i18n';

const FEATURES = [
  { key: 'landing.f1', icon: Briefcase },
  { key: 'landing.f2', icon: Receipt },
  { key: 'landing.f3', icon: FileText },
  { key: 'landing.f4', icon: Banknote },
] as const;

/** Soft survey-map picture: contour lines, a boundary and a marker. */
function SurveyArt() {
  return (
    <svg
      viewBox="0 0 480 360"
      className="h-full w-full"
      role="img"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="landing-art-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="rgb(var(--primary-rgb))" stopOpacity="0.14" />
          <stop offset="100%" stopColor="rgb(var(--primary-rgb))" stopOpacity="0.04" />
        </linearGradient>
      </defs>

      <rect width="480" height="360" rx="24" fill="url(#landing-art-bg)" />

      <g fill="none" stroke="rgb(var(--muted-rgb))" strokeOpacity="0.28" strokeWidth="1.5">
        <path d="M-10 270 C80 230 140 300 240 260 S400 220 490 250" />
        <path d="M-10 225 C90 185 150 255 245 215 S400 175 490 205" />
        <path d="M-10 180 C100 140 160 210 250 170 S400 130 490 160" />
        <path d="M-10 135 C110 95 170 165 255 125 S400 85 490 115" />
        <path d="M-10 90 C120 50 180 120 260 80 S400 40 490 70" />
      </g>

      <polygon
        points="120,250 190,120 330,100 380,220 250,280"
        fill="rgb(var(--primary-rgb))"
        fillOpacity="0.1"
        stroke="rgb(var(--primary-rgb))"
        strokeWidth="2.5"
        strokeDasharray="8 6"
      />

      {[
        [120, 250],
        [190, 120],
        [330, 100],
        [380, 220],
        [250, 280],
      ].map(([x, y]) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r="7"
          fill="rgb(var(--bg-rgb))"
          stroke="rgb(var(--primary-rgb))"
          strokeWidth="3"
        />
      ))}

      <g transform="translate(262 168)">
        <circle r="26" fill="rgb(var(--primary-rgb))" fillOpacity="0.16" />
        <circle r="10" fill="rgb(var(--primary-rgb))" />
      </g>
    </svg>
  );
}

export function LandingPage() {
  const { t } = useT();

  return (
    <div className="flex min-h-[100dvh] flex-col bg-page">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/85 pt-[var(--safe-top)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-[1180px] items-center justify-between gap-3 px-4 sm:px-6 lg:h-[72px]">
          <Link to="/" className="flex min-w-0 items-center gap-3" aria-label="Moraya home">
            <Logo size={40} />
            <span className="hidden truncate text-sm font-semibold tracking-[0.1em] text-ink sm:block">
              MORAYA LAND SURVEYORS
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <PublicToolbar />

            <Link
              to="/login"
              className="landing-login-button hidden !min-h-11 !px-5 !py-2 !text-sm lg:inline-flex"
            >
              {t('landing.employeeLogin')}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-[1180px] items-center gap-10 px-4 pb-12 pt-10 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:pb-20 lg:pt-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary">
              <MapPin size={14} aria-hidden="true" />
              {t('landing.badge')}
            </span>

            <h1 className="mt-5 text-[34px] font-bold leading-[1.15] tracking-tight text-ink sm:text-5xl lg:text-[56px]">
              {t('landing.title')}
            </h1>

            <p className="mt-5 max-w-[520px] text-base leading-relaxed text-muted sm:text-lg">
              {t('landing.subtitle')}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/login" className="landing-login-button">
                {t('landing.employeeLogin')}
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>

            <p className="mt-4 text-sm text-muted">
              {t('login.noAccount')}
            </p>
          </div>

          <div className="mx-auto aspect-[4/3] w-full max-w-[560px] overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            <SurveyArt />
          </div>
        </section>

        <section className="mx-auto w-full max-w-[1180px] px-4 pb-16 sm:px-6 lg:pb-24">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;

              return (
                <div
                  key={feature.key}
                  className="rounded-xl border border-line bg-surface p-5 shadow-card"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary-soft text-primary">
                    <Icon size={22} aria-hidden="true" />
                  </span>

                  <h2 className="mt-4 text-base font-semibold text-ink">
                    {t(`${feature.key}.title`)}
                  </h2>

                  <p className="mt-1.5 text-sm leading-relaxed text-muted">
                    {t(`${feature.key}.text`)}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface pb-[calc(var(--safe-bottom)+0.5rem)]">
        <div className="mx-auto flex w-full max-w-[1180px] items-center justify-between gap-3 px-4 py-5 text-xs text-muted sm:px-6">
          <span>© Moraya Land Surveyors</span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin size={13} aria-hidden="true" />
            {t('landing.place')}
          </span>
        </div>
      </footer>

      {/* Phones: the login button stays within thumb reach. */}
      <div className="sticky bottom-0 z-20 border-t border-line bg-surface/95 px-4 pb-[calc(var(--safe-bottom)+0.75rem)] pt-3 backdrop-blur-xl lg:hidden">
        <Link to="/login" className="landing-login-button w-full">
          {t('landing.employeeLogin')}
        </Link>
      </div>
    </div>
  );
}
