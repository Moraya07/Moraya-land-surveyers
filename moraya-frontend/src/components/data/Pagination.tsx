import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useT } from '../../i18n';
import { cn } from '../../lib/cn';

export interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
  className?: string;
}

export function Pagination({
  page,
  pageSize,
  total,
  onChange,
  className,
}: PaginationProps) {
  const { t } = useT();

  if (total <= pageSize || pageSize <= 0) {
    return null;
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const from = (currentPage - 1) * pageSize + 1;
  const to = Math.min(currentPage * pageSize, total);

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3',
        className,
      )}
    >
      <p className="text-xs text-muted">
        {t('common.showing', {
          from,
          to,
          total,
        })}
      </p>

      <div className="flex items-center gap-2">
        <button
          type="button"
          className="touch inline-flex h-11 w-11 items-center justify-center rounded-md border border-line bg-surface text-ink disabled:cursor-not-allowed disabled:opacity-40"
          disabled={currentPage <= 1}
          onClick={() => onChange(currentPage - 1)}
          aria-label={t('common.previous')}
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </button>

        <span className="min-w-24 text-center text-xs tabular text-muted">
          {t('common.page', {
            page: currentPage,
            pages: totalPages,
          })}
        </span>

        <button
          type="button"
          className="touch inline-flex h-11 w-11 items-center justify-center rounded-md border border-line bg-surface text-ink disabled:cursor-not-allowed disabled:opacity-40"
          disabled={currentPage >= totalPages}
          onClick={() => onChange(currentPage + 1)}
          aria-label={t('common.next')}
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}