import { AUTHOR, BLOG_PATH, BLOG_POSTS, blogPath } from './content/blog';
import { SITE } from './content/site';

const abs = (p: string) => `${SITE.url}${p}`;

const xml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 2026-12-02 becomes "Wed, 02 Dec 2026 00:00:00 GMT" (RFC 822, as RSS asks). */
export function rfc822(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toUTCString();
}

/** RSS 2.0 feed of all articles, newest first. Written to dist/feed.xml by the prerender script. */
export function buildFeed(): string {
  const newest = BLOG_POSTS[0]?.updated ?? BLOG_POSTS[0]?.date;
  const items = BLOG_POSTS.map(
    (p) =>
      `    <item>
      <title>${xml(p.title)}</title>
      <link>${abs(blogPath(p.slug))}</link>
      <guid isPermaLink="true">${abs(blogPath(p.slug))}</guid>
      <pubDate>${rfc822(p.date)}</pubDate>
      <category>${xml(p.category)}</category>
      <description>${xml(p.excerpt)}</description>
    </item>`,
  ).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(`${SITE.name} blog`)}</title>
    <link>${abs(BLOG_PATH)}</link>
    <atom:link href="${abs('/feed.xml')}" rel="self" type="application/rss+xml" />
    <description>${xml('Plain-English guides on land survey in Pune and across India.')}</description>
    <language>en-IN</language>
    <generator>${xml(AUTHOR)}</generator>${newest ? `\n    <lastBuildDate>${rfc822(newest)}</lastBuildDate>` : ''}
${items}
  </channel>
</rss>
`;
}

/** Last-changed date for the sitemap. Articles use their own date; the blog index uses the newest article. */
export function lastModified(path: string, today: string): string {
  const post = BLOG_POSTS.find((p) => blogPath(p.slug) === path);
  if (post) return post.updated;
  if (path === BLOG_PATH) return BLOG_POSTS[0]?.updated ?? today;
  return today;
}
