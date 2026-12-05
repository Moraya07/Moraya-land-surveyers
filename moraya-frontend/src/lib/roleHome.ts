import type { Role } from '../api/types';

/** The home page of each kind of account. */
export function roleHome(role: Role | string | undefined): string {
  return role === 'WORKER' ? '/worker' : '/admin';
}

/**
 * A saved "next" page is used only when it belongs to the account that
 * just signed in. An employee can never be sent to /admin, and an admin
 * can never be sent to /worker.
 */
export function destinationFor(
  search: string,
  role: Role | string | undefined,
): string {
  const home = roleHome(role);
  const requested = new URLSearchParams(search).get('next');

  if (
    requested &&
    requested.startsWith('/') &&
    !requested.startsWith('//') &&
    (requested === home || requested.startsWith(`${home}/`) ||
      requested.startsWith(`${home}?`))
  ) {
    return requested;
  }

  return home;
}
