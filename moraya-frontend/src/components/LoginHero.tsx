import { Briefcase, FileText, Receipt } from 'lucide-react';

import { useT } from '../i18n';

interface LoginHeroProps {
  /** `panel` fills a desktop column, `banner` is the short mobile strip. */
  variant: 'panel' | 'banner';
}

const FEATURES = [
  { key: 'landing.f1', icon: Briefcase },
  { key: 'landing.f2', icon: Receipt },
  { key: 'landing.f3', icon: FileText },
] as const;

/**
 * Site video shown beside (desktop) or above (mobile) the sign-in form.
 * The video is muted, looping and inline so it can autoplay everywhere.
 * With "reduce motion" on, only the poster image is shown.
 * The caption card uses the app theme tokens, so it follows light/dark.
 */
export function LoginHero({ variant }: LoginHeroProps) {
  const { t } = useT();
  const isPanel = variant === 'panel';

  return (
    <div
      className={
        isPanel
          ? 'relative h-full min-h-[480px] overflow-hidden rounded-xl border border-line bg-neutral-soft shadow-card'
          : 'relative h-[190px] w-full overflow-hidden rounded-xl border border-line bg-neutral-soft'
      }
    >
      <video
        className="absolute inset-0 h-full w-full object-cover motion-reduce:hidden"
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        poster="/login-hero-poster.jpg"
        aria-hidden="true"
        tabIndex={-1}
      >
        <source src="/login-hero.mp4" type="video/mp4" />
      </video>

      {/* Poster only, when the visitor prefers reduced motion. */}
      <img
        src="/login-hero-poster.jpg"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="absolute inset-0 hidden h-full w-full object-cover motion-reduce:block"
      />

      <div
        className={
          isPanel
            ? 'absolute inset-x-4 bottom-4 rounded-xl border border-line bg-surface p-5 text-ink shadow-pop'
            : 'absolute inset-x-3 bottom-3 rounded-xl border border-line bg-surface px-4 py-3 text-ink shadow-pop'
        }
      >
        <h2
          className={
            isPanel
              ? 'text-[26px] font-bold leading-[1.15] tracking-tight'
              : 'text-base font-bold leading-snug tracking-tight'
          }
        >
          {t('landing.title')}
        </h2>

        {isPanel && (
          <>
            <p className="mt-2 max-w-[440px] text-sm leading-relaxed text-muted">
              {t('landing.subtitle')}
            </p>

            <ul className="mt-4 flex flex-wrap gap-2">
              {FEATURES.map((item) => {
                const Icon = item.icon;

                return (
                  <li
                    key={item.key}
                    className="flex items-center gap-2 rounded-full border border-line bg-neutral-soft px-3 py-1.5 text-xs font-medium"
                  >
                    <Icon size={14} aria-hidden="true" />
                    {t(`${item.key}.title`)}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
