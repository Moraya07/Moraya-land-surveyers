import { describe, expect, it } from 'vitest';

import { CLIENTS } from './clients';

describe('clients', () => {
  it('has complete, honest entries', () => {
    expect(new Set(CLIENTS.map((c) => c.name)).size).toBe(CLIENTS.length);
    for (const c of CLIENTS) {
      expect(c.name.trim().length).toBeGreaterThan(1);
      expect(c.logo).toMatch(/^\/images\/clients\/.+\.(webp|png|svg)$/);
      expect(c.alt.toLowerCase()).toContain(c.name.toLowerCase());
      if (c.url) expect(c.url).toMatch(/^https:\/\//);
      expect(`${c.name} ${c.alt}`).not.toMatch(/todo|lorem|placeholder/i);
    }
  });
});
