import { createRoot, hydrateRoot } from 'react-dom/client';

import { SitePage } from './SitePage';
import { findRoute } from './routes';
import './site.css';

/** Returns false when the address is not a real website page, so the caller can load the work app. */
export function bootSite(path: string): boolean {
  if (!findRoute(path)) return false;

  const root = document.getElementById('root');
  if (!root) throw new Error('Root element #root was not found.');

  const page = <SitePage path={path} />;
  if (root.hasChildNodes()) hydrateRoot(root, page);
  else createRoot(root).render(page);
  return true;
}
