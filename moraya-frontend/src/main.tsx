import './index.css';
import { isPublicPath, normalizePath } from './site/publicPaths';

/*
 * One entry, two programs.
 *  - Public pages (see src/site/publicPaths.ts) were prerendered to HTML at
 *    build time. Visitors get the small site bundle that hydrates that HTML.
 *  - Everything else is the work app, loaded only when needed.
 * An installed app (standalone window) opens "/" as the app, not the site.
 */
const path = normalizePath(window.location.pathname);
const standalone =
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

function loadApp(): void {
  void import('./boot-app').then((m) => m.bootApp());
}

/** A prefix such as /services/ matched, but no such page exists: act like any other app address. */
function leaveSite(): void {
  const root = document.documentElement;
  root.classList.add('is-app');
  document.title = 'Moraya Land Surveyors';
  document
    .querySelectorAll('link[rel="canonical"],meta[property^="og:"],meta[name="twitter:card"],script[type="application/ld+json"]')
    .forEach((el) => el.remove());
  document.querySelector<HTMLMetaElement>('meta[name="robots"]')?.setAttribute('content', 'noindex,nofollow');
  const rootEl = document.getElementById('root');
  if (rootEl) rootEl.textContent = '';
  loadApp();
}

if (isPublicPath(path) && !(path === '/' && standalone)) {
  void import('./site/boot-site').then((m) => {
    if (!m.bootSite(path)) leaveSite();
  });
} else {
  loadApp();
}
