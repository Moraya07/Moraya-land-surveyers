import { useSearchParams } from 'react-router-dom';

/**
 * "Return to" support, so Back goes to the screen the user actually came from.
 *
 * A screen that opens a child page (site -> add income) adds
 * `?returnTo=/admin/sites/<id>` to the link. The child uses it for its Back
 * button and carries it on to the next page (add income -> income details), so
 * Back from there lands on the site again instead of the general income list.
 *
 * Only in-app paths are accepted; anything else is ignored.
 */
export function safeReturnTo(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return undefined;
  }
  return value;
}

/** Adds ?returnTo=... to a path (keeping any existing query string). */
export function withReturnTo(path: string, returnTo: string | undefined): string {
  if (!returnTo) return path;
  const joiner = path.includes('?') ? '&' : '?';
  return `${path}${joiner}returnTo=${encodeURIComponent(returnTo)}`;
}

export interface ReturnTo {
  /** Where Back should go: the screen we came from, or the default list. */
  back: string;
  /** The raw return target, when there is one. */
  returnTo: string | undefined;
  /** Builds a link to another page that keeps the same return target. */
  carry: (path: string) => string;
}

export function useReturnTo(fallback: string): ReturnTo {
  const [searchParams] = useSearchParams();
  const returnTo = safeReturnTo(searchParams.get('returnTo'));

  return {
    back: returnTo ?? fallback,
    returnTo,
    carry: (path) => withReturnTo(path, returnTo),
  };
}
