/*
 * The one list that decides which addresses belong to the public website.
 * Kept tiny and free of imports: src/main.tsx reads it before anything else
 * loads, so it must not pull the website into the work app's first file.
 *
 * index.html has an inline copy of the same lists (it runs before any module).
 * src/site/routes.test.ts fails if the two drift apart.
 */
export const STATIC_PUBLIC_PATHS = ['/', '/privacy', '/terms', '/blog', '/service-areas', '/contact'] as const;
export const PUBLIC_PREFIXES = ['/services/', '/blog/', '/service-areas/'] as const;

export function normalizePath(path: string): string {
  return path.replace(/\/+$/, '') || '/';
}

export function isPublicPath(path: string): boolean {
  const p = normalizePath(path);
  return (
    (STATIC_PUBLIC_PATHS as readonly string[]).includes(p) ||
    PUBLIC_PREFIXES.some((prefix) => p.startsWith(prefix))
  );
}
