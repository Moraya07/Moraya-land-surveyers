
import type { ReactNode } from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import { useT } from '../../i18n';
import { friendlyError } from '../../api/errors';
import { cn } from '../../lib/cn';
import { Button } from '../ui/Button';

export interface SkeletonBlockProps {
  h?: string;
  w?: string;
  className?: string;
}

export function SkeletonBlock({
  h = 'h-4',
  w = 'w-full',
  className,
}: SkeletonBlockProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-pulse rounded-md bg-neutral-soft',
        h,
        w,
        className,
      )}
    />
  );
}

export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div
      aria-label="Loading"
      className="overflow-hidden rounded-lg border border-line bg-surface"
    >
      <div className="flex gap-4 border-b border-line bg-page px-4 py-3">
        {[1, 2, 3, 4].map((item) => (
          <SkeletonBlock key={item} h="h-3" w="w-24" />
        ))}
      </div>

      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="flex items-center gap-4 border-b border-line px-4 py-4 last:border-0"
        >
          {[1, 2, 3, 4].map((item) => (
            <SkeletonBlock key={item} h="h-4" w="w-24" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SkeletonCards({ count = 4 }: { count?: number }) {
  return (
    <div aria-label="Loading" className="flex flex-col gap-2">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="rounded-lg border border-line bg-surface p-4"
        >
          <SkeletonBlock h="h-4" w="w-2/3" />
          <SkeletonBlock h="h-3" w="w-1/3" className="mt-3" />
          <SkeletonBlock h="h-3" w="w-1/2" className="mt-4" />
        </div>
      ))}
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex min-h-48 flex-col items-center justify-center px-4 py-8 text-center',
        className,
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-neutral-soft text-muted">
        <Inbox size={21} aria-hidden="true" />
      </div>

      <h3 className="text-sm font-semibold text-ink">{title}</h3>

      {description && (
        <p className="mt-1 max-w-md text-sm text-muted">
          {description}
        </p>
      )}

      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}

function getRequestId(error: unknown): string | undefined {
  if (
    typeof error === 'object' &&
    error !== null &&
    'requestId' in error &&
    typeof error.requestId === 'string'
  ) {
    return error.requestId;
  }

  return undefined;
}

export function ErrorState({
  error,
  onRetry,
  className,
}: ErrorStateProps) {
  const { t } = useT();

  const message = friendlyError(error, t);
  const requestId = getRequestId(error);

  return (
    <div
      role="alert"
      className={cn(
        'flex min-h-48 flex-col items-center justify-center px-4 py-8 text-center',
        className,
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-bad-soft text-bad">
        <AlertCircle size={21} aria-hidden="true" />
      </div>

      <h3 className="text-sm font-semibold text-ink">
        {message}
      </h3>

      {requestId && (
        <p className="mt-2 text-xs text-muted">
          {requestId}
        </p>
      )}

      {onRetry && (
        <Button
          type="button"
          variant="secondary"
          size="md"
          leftIcon={<RefreshCw size={15} />}
          onClick={onRetry}
          className="mt-4"
        >
          {t('common.retry')}
        </Button>
      )}
    </div>
  );
}
