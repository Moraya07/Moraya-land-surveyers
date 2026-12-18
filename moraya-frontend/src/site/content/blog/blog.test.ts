import { describe, expect, it } from 'vitest';

import { findService } from '../services';
import {
  BLOG_POSTS,
  blockText,
  bodyWords,
  formatDate,
  headingId,
  readingMinutes,
  tableOfContents,
} from './index';

const LINK = /\[([^\]]+)\]\((\/[^)]*)\)/g;

function links(post: (typeof BLOG_POSTS)[number]): { text: string; href: string }[] {
  const raw = post.body.flatMap((b) =>
    b.type === 'ul' || b.type === 'ol' ? [...b.items] : [b.type === 'callout' ? `${b.title} ${b.text}` : b.text],
  );
  return raw.flatMap((t) => [...t.matchAll(LINK)].map((m) => ({ text: m[1] ?? '', href: m[2] ?? '' })));
}

const BANNED = [
  /court[- ]admissible/i,
  /accepted by (all|every|any)/i,
  /100\s?%/,
  /\bfree\b/i,
  /guarantee/i,
  /₹|\brs\.?\s?\d|\bINR\b/i,
  /\bISO\b/,
  /\bPSU\b/,
  /award/i,
  /licensed surveyor/i,
  /\bcheap/i,
  /\blowest price/i,
  /\bTODO\b|lorem|placeholder/i,
];

describe('blog posts', () => {
  it('has the 6 starter articles', () => {
    expect(BLOG_POSTS.map((p) => p.slug).sort()).toEqual(
      [
        'choose-land-surveyor-pune',
        'plot-sub-division-steps',
        'road-survey-deliverables',
        'topographic-survey-contour-map',
        'total-station-vs-dgps',
        'what-is-boundary-survey',
      ].sort(),
    );
  });

  it('is sorted newest first and uses unique slugs, titles and descriptions', () => {
    const dates = BLOG_POSTS.map((p) => p.date);
    expect(dates).toEqual([...dates].sort().reverse());
    for (const key of ['slug', 'title', 'metaTitle', 'metaDescription', 'excerpt'] as const) {
      expect(new Set(BLOG_POSTS.map((p) => p[key])).size).toBe(BLOG_POSTS.length);
    }
  });

  for (const post of BLOG_POSTS) {
    describe(post.slug, () => {
      it('has valid meta fields', () => {
        expect(post.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
        expect(post.metaTitle.length).toBeLessThanOrEqual(60);
        expect(post.metaDescription.length).toBeLessThanOrEqual(155);
        expect(post.metaDescription.length).toBeGreaterThan(80);
        expect(post.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(post.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(post.updated >= post.date).toBe(true);
        expect(post.excerpt.length).toBeLessThanOrEqual(200);
      });

      it('has 900+ words', () => {
        expect(bodyWords(post)).toBeGreaterThanOrEqual(900);
      });

      it('has unique heading ids and at least 3 h2 headings for the contents list', () => {
        const ids = post.body.flatMap((b) => (b.type === 'h2' || b.type === 'h3' ? [headingId(b.text)] : []));
        expect(new Set(ids).size).toBe(ids.length);
        expect(tableOfContents(post).length).toBeGreaterThanOrEqual(3);
        expect(readingMinutes(post)).toBeGreaterThanOrEqual(4);
      });

      it('links to at least 2 service pages with descriptive anchors', () => {
        const serviceLinks = links(post).filter((l) => l.href.startsWith('/services/'));
        expect(new Set(serviceLinks.map((l) => l.href)).size).toBeGreaterThanOrEqual(2);
        for (const l of serviceLinks) {
          expect(findService(l.href.replace('/services/', ''))).toBeDefined();
          expect(l.text.split(/\s+/).length).toBeGreaterThanOrEqual(2);
          expect(l.text).not.toMatch(/^(click )?here$|^read more$/i);
        }
      });

      it('only links to pages that exist', () => {
        for (const l of links(post)) {
          const ok =
            l.href === '/#contact' ||
            l.href.startsWith('/services/') ||
            BLOG_POSTS.some((p) => l.href === `/blog/${p.slug}`);
          expect(ok, `${l.href} in ${post.slug}`).toBe(true);
        }
      });

      it('lists real related services', () => {
        expect(post.relatedServices.length).toBeGreaterThanOrEqual(2);
        for (const slug of post.relatedServices) expect(findService(slug)).toBeDefined();
      });

      it('avoids prices, promises and made-up claims', () => {
        const text = [post.title, post.excerpt, post.metaDescription, ...post.body.map(blockText)].join('\n');
        for (const rule of BANNED) expect(text, String(rule)).not.toMatch(rule);
      });

      it('points to the local office where rules differ', () => {
        const text = post.body.map(blockText).join(' ');
        if (/rules|permission|approval|papers differ/i.test(text)) {
          expect(text).toMatch(/local (land records|authority|office)|land records or revenue office/i);
        }
      });
    });
  }
});

describe('formatDate', () => {
  it('writes a fixed, readable date', () => {
    expect(formatDate('2026-12-02')).toBe('2 December 2026');
    expect(formatDate('2027-01-15')).toBe('15 January 2027');
  });
});
