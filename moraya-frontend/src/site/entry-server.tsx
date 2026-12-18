import { renderToString } from 'react-dom/server';

import { SitePage } from './SitePage';
import { ROUTES, findRoute } from './routes';

export { SITE } from './content/site';
export { buildFeed, lastModified } from './feed';

export const PUBLIC_PATHS: readonly string[] = ROUTES.map((r) => r.path);

export function headFor(path: string) {
  const route = findRoute(path);
  if (!route) throw new Error(`No route for ${path}`);
  return route.head();
}

export function render(path: string): string {
  return renderToString(<SitePage path={path} />);
}
