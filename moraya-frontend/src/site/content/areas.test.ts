import { describe, expect, it } from 'vitest';

import { AREAS, AREAS_INDEX, AREA_BLURBS, areaOwnText, countWords } from './areas';
import { findService } from './services';

/** Same banned claims as the blog tests and the Master Prompt (hard rules, section 5). */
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
  /working hours|open (daily|24)|\bmon(day)?\s*[-–]\s*sat/i,
];

const KEEP_PUNE_REGION = [
  'pune',
  'pimpri-chinchwad',
  'hinjewadi',
  'wakad',
  'baner',
  'kothrud',
  'hadapsar',
  'wagholi',
];

const words = (text: string) => text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);

/** Share of 5-word runs in `a` that also appear in `b`. */
function overlap(a: string, b: string, n = 5): number {
  const shingles = (t: string) => {
    const w = words(t);
    const out = new Set<string>();
    for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(' '));
    return out;
  };
  const sa = shingles(a);
  const sb = shingles(b);
  if (!sa.size) return 0;
  let same = 0;
  for (const s of sa) if (sb.has(s)) same++;
  return same / sa.size;
}

describe('service areas', () => {
  it('starts with the 8 areas from the Master Prompt, all near Pune', () => {
    expect(AREAS.map((a) => a.slug)).toEqual(KEEP_PUNE_REGION);
  });

  it('uses unique slugs, titles, descriptions and keywords', () => {
    for (const key of ['slug', 'name', 'keyword', 'metaTitle', 'metaDescription'] as const) {
      expect(new Set(AREAS.map((a) => a[key])).size).toBe(AREAS.length);
    }
  });

  it('keeps meta tags inside the length limits and the keyword in the title and description', () => {
    for (const a of AREAS) {
      expect(a.metaTitle.length, `${a.slug} title`).toBeLessThanOrEqual(60);
      expect(a.metaDescription.length, `${a.slug} description`).toBeLessThanOrEqual(155);
      expect(a.metaTitle).toContain(a.name);
      expect(a.metaDescription).toContain(a.name);
      expect(a.keyword).toBe(`land surveyor in ${a.name}`);
    }
    expect(AREAS_INDEX.metaTitle.length).toBeLessThanOrEqual(60);
    expect(AREAS_INDEX.metaDescription.length).toBeLessThanOrEqual(155);
  });

  it('has 400+ words of its own text on every page (anti-doorway rule)', () => {
    for (const a of AREAS) {
      expect(countWords(areaOwnText(a)), a.slug).toBeGreaterThanOrEqual(400);
    }
  });

  it('puts the main keyword in the first paragraph, written naturally', () => {
    for (const a of AREAS) {
      expect(a.intro[0].toLowerCase(), a.slug).toContain(a.keyword.toLowerCase());
    }
  });

  it('shares no more than about 30% of its text with any other area page', () => {
    for (const a of AREAS) {
      for (const b of AREAS) {
        if (a === b) continue;
        expect(overlap(areaOwnText(a), areaOwnText(b)), `${a.slug} vs ${b.slug}`).toBeLessThan(0.3);
      }
    }
  });

  it('links only to real services, 4 or 5 of them, each with its own reason', () => {
    for (const a of AREAS) {
      expect(a.services.length, a.slug).toBeGreaterThanOrEqual(4);
      expect(a.services.length, a.slug).toBeLessThanOrEqual(5);
      expect(new Set(a.services.map((s) => s.slug)).size).toBe(a.services.length);
      for (const s of a.services) {
        expect(findService(s.slug), `${a.slug} -> ${s.slug}`).toBeDefined();
        expect(s.why.length).toBeGreaterThan(30);
      }
    }
  });

  it('has 2 or 3 FAQs, 4 or 5 jobs, 3 or 4 things to keep ready and 2 or 3 nearby areas', () => {
    for (const a of AREAS) {
      expect(a.faqs.length, a.slug).toBeGreaterThanOrEqual(2);
      expect(a.faqs.length, a.slug).toBeLessThanOrEqual(3);
      expect(a.typicalJobs.length, a.slug).toBeGreaterThanOrEqual(4);
      expect(a.typicalJobs.length, a.slug).toBeLessThanOrEqual(5);
      expect(a.keepReady.length, a.slug).toBeGreaterThanOrEqual(3);
      expect(a.keepReady.length, a.slug).toBeLessThanOrEqual(4);
      expect(a.nearby.length, a.slug).toBeGreaterThanOrEqual(2);
      expect(a.nearby.length, a.slug).toBeLessThanOrEqual(3);
      for (const slug of a.nearby) {
        expect(slug).not.toBe(a.slug);
        expect(AREAS.some((x) => x.slug === slug), `${a.slug} -> ${slug}`).toBe(true);
      }
    }
  });

  it('has a card blurb for every area', () => {
    for (const a of AREAS) expect(AREA_BLURBS[a.slug]?.length, a.slug).toBeGreaterThan(20);
  });

  it('says clearly that we serve all India', () => {
    expect(AREAS_INDEX.allIndia).toBe('We serve all India. Call us for your city.');
  });

  it('makes no unproven claims and shows no fake address or working hours', () => {
    const everything = [...AREAS.map(areaOwnText), AREAS_INDEX.intro.join(' '), AREAS_INDEX.otherCities].join('\n');
    for (const rule of BANNED) expect(everything).not.toMatch(rule);
    // The office is only ever in Shivane.
    expect(everything).not.toMatch(/our (local )?office (is )?in (?!shivane)/i);
  });

  it('uses the spelling "surveyer" once at most on the whole site (never stuffed)', () => {
    const all = AREAS.map(areaOwnText).join(' ');
    expect((all.match(/surveyer/gi) ?? []).length).toBeLessThanOrEqual(1);
  });
});
