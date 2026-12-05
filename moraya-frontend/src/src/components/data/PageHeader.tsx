import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { useT } from '../../i18n';
import { cn } from '../../lib/cn';
import { usePageBack, usePageTitle } from '../layout/TopBar';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  backTo?: string;
  actions?: ReactNode;
  /** On phones, show the single action as a floating "+" button. */
  fab?: boolean;
}

export function PageHeader({
  title,
  subtitle,
  backTo,
  actions,
  fab = false,
}: PageHeaderProps) {
  const { t } = useT();

  // On mobile the title and back button are shown by the app bar.
  usePageTitle(title);
  usePageBack(backTo);

  return (
    <header className="app-header mb-4 flex flex-col gap-3 lg:mb-5">
      <div
        className={cn(
          'min-w-0 items-start gap-3 lg:flex',
          subtitle ? 'flex' : 'hidden',
        )}
      >
        {backTo && (
          <Link
            to={backTo}
            aria-label={t('common.back')}
            className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink hover:bg-neutral-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:inline-flex"
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </Link>
        )}

        <div className="min-w-0 flex-1">
          <h1 className="hidden break-words py-2 text-xl font-bold leading-7 tracking-tight text-ink lg:block">
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm leading-5 text-muted lg:mt-1">{subtitle}</p>
          )}
        </div>
      </div>

      {actions && (
        <div
          className={cn(
            'app-actions flex flex-wrap items-center gap-2 sm:pl-0',
            fab && 'app-fab',
          )}
        >
          {actions}
        </div>
      )}
    </header>
  );
}