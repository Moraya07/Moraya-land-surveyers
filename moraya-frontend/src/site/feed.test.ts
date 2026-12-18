import { describe, expect, it } from 'vitest';

import { BLOG_POSTS } from './content/blog';
import { buildFeed, lastModified, rfc822 } from './feed';

describe('feed.xml', () => {
  it('has one item per article, with absolute links', () => {
    const xml = buildFeed();
    expect((xml.match(/<item>/g) ?? []).length).toBe(BLOG_POSTS.length);
    for (const p of BLOG_POSTS) expect(xml).toContain(`<link>https://morayalandsurveyors.com/blog/${p.slug}</link>`);
    expect(xml.startsWith('<?xml')).toBe(true);
    expect(xml).toContain('<language>en-IN</language>');
  });

  it('formats dates the way RSS asks', () => {
    expect(rfc822('2026-12-02')).toBe('Wed, 02 Dec 2026 00:00:00 GMT');
  });

  it('escapes characters that break XML', () => {
    expect(buildFeed()).not.toMatch(/&(?!amp;|lt;|gt;|quot;|#)/);
  });
});

describe('sitemap dates', () => {
  it('uses the article date for articles and the newest one for the blog index', () => {
    const newest = BLOG_POSTS[0]!;
    expect(lastModified(`/blog/${newest.slug}`, '2099-01-01')).toBe(newest.updated);
    expect(lastModified('/blog', '2099-01-01')).toBe(newest.updated);
    expect(lastModified('/privacy', '2099-01-01')).toBe('2099-01-01');
  });
});
