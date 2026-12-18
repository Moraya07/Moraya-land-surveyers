import { createElement, type ComponentType } from 'react';

import { AreaPage, AreasIndexPage } from './components/AreaPages';
import { BlogIndexPage, BlogPostPage } from './components/Blog';
import { ServicePage } from './components/ServicePage';
import { AREAS, AREAS_PATH, areaPath } from './content/areas';
import { BLOG_POSTS, blogPath } from './content/blog';
import { SERVICES, servicePath } from './content/services';
import { ContactPage, HomePage, PrivacyPage, TermsPage } from './pages';
import { areaHead, areasIndexHead, blogIndexHead, contactHead, homeHead, postHead, privacyHead, serviceHead, termsHead, type PageHead } from './seo';
import { normalizePath } from './publicPaths';

export { isPublicPath, normalizePath, PUBLIC_PREFIXES, STATIC_PUBLIC_PATHS } from './publicPaths';

/**
 * The one table of public website pages. To add a page, add a row here.
 * The prerender script writes one HTML file and one sitemap entry per row.
 */
export interface SiteRoute {
  path: string;
  page: ComponentType;
  head: () => PageHead;
}

export const ROUTES: readonly SiteRoute[] = [
  { path: '/', page: HomePage, head: homeHead },
  { path: '/privacy', page: PrivacyPage, head: privacyHead },
  { path: '/terms', page: TermsPage, head: termsHead },
  { path: '/contact', page: ContactPage, head: contactHead },
  { path: '/blog', page: BlogIndexPage, head: blogIndexHead },
  ...BLOG_POSTS.map(
    (post): SiteRoute => ({
      path: blogPath(post.slug),
      page: () => createElement(BlogPostPage, { post }),
      head: () => postHead(post),
    }),
  ),
  { path: AREAS_PATH, page: AreasIndexPage, head: areasIndexHead },
  ...AREAS.map(
    (area): SiteRoute => ({
      path: areaPath(area.slug),
      page: () => createElement(AreaPage, { area }),
      head: () => areaHead(area),
    }),
  ),
  ...SERVICES.map(
    (service): SiteRoute => ({
      path: servicePath(service.slug),
      page: () => createElement(ServicePage, { service }),
      head: () => serviceHead(service),
    }),
  ),
];

export function findRoute(path: string): SiteRoute | undefined {
  const p = normalizePath(path);
  return ROUTES.find((r) => r.path === p);
}
