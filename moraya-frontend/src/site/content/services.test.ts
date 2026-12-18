import { describe, expect, it } from 'vitest';

import { SERVICES } from './services';

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

function pageText(s: (typeof SERVICES)[number]): string {
  return [
    s.h1,
    ...s.intro,
    ...s.whatYouGet,
    ...s.whenYouNeedIt,
    ...s.process.flatMap((p) => [p.title, p.text]),
    ...s.faqs.flatMap((f) => [f.q, f.a]),
  ].join(' ');
}

const BANNED = [
  /court[- ]admissible/i,
  /accepted by/i,
  /100\s?%/,
  /\bfree\b/i,
  /guarantee/i,
  /₹|\brs\.?\s?\d|\bINR\b/i,
  /\bISO\b/,
  /\bPSU\b/,
  /award/i,
  /licensed surveyor/i,
];

describe('service pages', () => {
  it('has the 10 services from the plan', () => {
    expect(SERVICES.map((s) => s.slug)).toEqual([
      'boundary-survey',
      'topographic-survey',
      'contour-mapping',
      'road-survey',
      'pipeline-survey',
      'water-supply-irrigation-survey',
      'construction-survey',
      'dgps-total-station-survey',
      'plot-sub-division',
      'drone-survey',
    ]);
  });

  for (const s of SERVICES) {
    describe(s.slug, () => {
      it('has 450+ words of text', () => {
        expect(words(pageText(s))).toBeGreaterThanOrEqual(450);
      });

      it('keeps meta tags within limits', () => {
        expect(s.metaTitle.length).toBeLessThanOrEqual(60);
        expect(s.metaDescription.length).toBeLessThanOrEqual(155);
        expect(s.metaDescription.length).toBeGreaterThan(80);
      });

      it('uses the primary keyword in the H1, first paragraph and meta', () => {
        const k = s.keyword.toLowerCase();
        expect(s.h1.toLowerCase()).toContain(k);
        expect(s.intro[0].toLowerCase()).toContain(k);
        expect(`${s.metaTitle} ${s.metaDescription}`.toLowerCase()).toContain(k.replace(/ in pune$/, ''));
        expect(s.metaTitle).toContain('Moraya Land Surveyors');
      });

      it('mentions Moraya Land Surveyors, Pune and India', () => {
        const text = pageText(s);
        expect(text).toContain('Moraya Land Surveyors');
        expect(text).toContain('Pune');
        expect(text).toContain('India');
      });

      it('has 2 intro paragraphs, 4 process steps in order, and 3 FAQs', () => {
        expect(s.intro).toHaveLength(2);
        expect(s.process.map((p) => p.title)).toEqual([
          'Site visit and scope',
          'Field survey',
          'Data processing and drawings',
          'Delivery and support',
        ]);
        expect(s.faqs).toHaveLength(3);
        expect(s.whatYouGet.length).toBeGreaterThanOrEqual(5);
        expect(s.whenYouNeedIt.length).toBeGreaterThanOrEqual(5);
      });

      it('links to 3 different, existing related services', () => {
        const slugs = SERVICES.map((x) => x.slug);
        expect(new Set(s.related).size).toBe(3);
        for (const r of s.related) {
          expect(slugs).toContain(r);
          expect(r).not.toBe(s.slug);
        }
      });

      it('makes no claim the owner has not approved', () => {
        const text = pageText(s) + ' ' + s.metaDescription;
        for (const rule of BANNED) expect(text).not.toMatch(rule);
      });
    });
  }

  it('has unique titles, descriptions, H1s and FAQ questions', () => {
    for (const field of ['metaTitle', 'metaDescription', 'h1'] as const) {
      expect(new Set(SERVICES.map((s) => s[field])).size).toBe(SERVICES.length);
    }
    const questions = SERVICES.flatMap((s) => s.faqs.map((f) => f.q));
    expect(new Set(questions).size).toBe(questions.length);
  });

  it('shares no paragraph, list item or step text between pages', () => {
    const pieces = SERVICES.flatMap((s) => [
      ...s.intro,
      ...s.whatYouGet,
      ...s.whenYouNeedIt,
      ...s.process.map((p) => p.text),
      ...s.faqs.map((f) => f.a),
    ]);
    expect(new Set(pieces).size).toBe(pieces.length);
  });
});
