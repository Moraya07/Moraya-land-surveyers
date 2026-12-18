import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { AREAS } from './content/areas';
import { BLOG_POSTS } from './content/blog';
import { SERVICES } from './content/services';
import { PUBLIC_PREFIXES, ROUTES, STATIC_PUBLIC_PATHS, findRoute, isPublicPath } from './routes';

describe('route table', () => {
  it('has home, privacy, terms and one page per service', () => {
    const paths = ROUTES.map((r) => r.path);
    expect(paths).toEqual(expect.arrayContaining(['/', '/privacy', '/terms']));
    for (const s of SERVICES) expect(paths).toContain(`/services/${s.slug}`);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('has a /contact page with ContactPage and BreadcrumbList schema', () => {
    const route = findRoute('/contact')!;
    expect(route).toBeDefined();
    const types = route.head().jsonLd.map((o) => (o as { '@type': string })['@type']);
    expect(types).toEqual(['ContactPage', 'BreadcrumbList']);
    expect(route.head().title).toContain('Moraya Land Surveyors');
  });

  it('has the service-areas index and one page per area', () => {
    const paths = ROUTES.map((r) => r.path);
    expect(paths).toContain('/service-areas');
    for (const a of AREAS) expect(paths).toContain(`/service-areas/${a.slug}`);
  });

  it('adds Service (with that area), BreadcrumbList and FAQPage schema to every area page', () => {
    for (const a of AREAS) {
      const head = findRoute(`/service-areas/${a.slug}`)!.head();
      const types = head.jsonLd.map((o) => (o as { '@type': string })['@type']);
      expect(types).toEqual(['Service', 'BreadcrumbList', 'FAQPage']);
      const service = head.jsonLd[0] as { areaServed: { name: string } };
      expect(service.areaServed.name).toContain(a.name);
      const crumbs = head.jsonLd[1] as { itemListElement: { name: string }[] };
      expect(crumbs.itemListElement.map((c) => c.name)).toEqual(['Home', 'Service Areas', `Land Surveyor in ${a.name}`]);
    }
  });

  it('has the blog index and one page per article', () => {
    const paths = ROUTES.map((r) => r.path);
    expect(paths).toContain('/blog');
    for (const p of BLOG_POSTS) expect(paths).toContain(`/blog/${p.slug}`);
  });

  it('adds Article and BreadcrumbList schema to every article, with the business as author', () => {
    for (const p of BLOG_POSTS) {
      const head = findRoute(`/blog/${p.slug}`)!.head();
      const types = head.jsonLd.map((o) => (o as { '@type': string })['@type']);
      expect(types).toEqual(['Article', 'BreadcrumbList']);
      const article = head.jsonLd[0] as { author: { name: string }; datePublished: string; headline: string };
      expect(article.author.name).toBe('Moraya Land Surveyors');
      expect(article.datePublished).toBe(p.date);
      expect(article.headline).toBe(p.title);
      expect(head.ogType).toBe('article');
    }
  });

  it('gives the blog index a Blog schema listing every article', () => {
    const head = findRoute('/blog')!.head();
    const blog = head.jsonLd.find((o) => (o as { '@type': string })['@type'] === 'Blog') as { blogPost: unknown[] };
    expect(blog.blogPost).toHaveLength(BLOG_POSTS.length);
  });

  it('gives every route a canonical that matches its path and a valid head', () => {
    for (const r of ROUTES) {
      const head = r.head();
      expect(head.canonical).toBe(`https://morayalandsurveyors.com${r.path}`);
      expect(head.title.length).toBeLessThanOrEqual(70);
      expect(head.description.length).toBeLessThanOrEqual(160);
    }
  });

  it('adds Service, BreadcrumbList and FAQPage schema to every service page', () => {
    for (const s of SERVICES) {
      const types = findRoute(`/services/${s.slug}`)!
        .head()
        .jsonLd.map((o) => (o as { '@type': string })['@type']);
      expect(types).toEqual(['Service', 'BreadcrumbList', 'FAQPage']);
    }
  });

  it('finds routes with or without a trailing slash', () => {
    expect(findRoute('/services/boundary-survey/')?.path).toBe('/services/boundary-survey');
    expect(findRoute('/services/nothing-here')).toBeUndefined();
  });
});

describe('isPublicPath', () => {
  it('accepts the website and rejects the work app', () => {
    for (const p of ['/', '/privacy', '/terms/', '/blog', '/blog/', '/services/road-survey', '/blog/any', '/service-areas', '/contact', '/contact/', '/service-areas/', '/service-areas/baner']) {
      expect(isPublicPath(p)).toBe(true);
    }
    for (const p of ['/login', '/admin/dashboard', '/worker/home', '/reset-password', '/services', '/servicesx', '/blogs', '/blogx']) {
      expect(isPublicPath(p)).toBe(false);
    }
  });

  it('matches the inline script in index.html', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    for (const p of STATIC_PUBLIC_PATHS) expect(html).toContain(`'${p}'`);
    for (const p of PUBLIC_PREFIXES) expect(html).toContain(`'${p}'`);
  });
});
