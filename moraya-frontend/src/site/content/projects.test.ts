import { describe, expect, it } from 'vitest';

import { PROJECTS } from './projects';
import { SERVICES } from './services';

describe('projects', () => {
  it('uses real services, unique ids and complete fields', () => {
    const slugs = SERVICES.map((s) => s.slug);
    expect(new Set(PROJECTS.map((p) => p.id)).size).toBe(PROJECTS.length);
    for (const p of PROJECTS) {
      expect(slugs).toContain(p.category);
      expect(p.image).toMatch(/^\/images\/projects\/.+\.webp$/);
      expect(p.alt.trim().length).toBeGreaterThan(10);
      expect(p.title.trim().length).toBeGreaterThan(3);
      expect(p.location.trim().length).toBeGreaterThan(1);
      expect(p.title).not.toMatch(/todo|lorem|placeholder/i);
    }
  });
});
