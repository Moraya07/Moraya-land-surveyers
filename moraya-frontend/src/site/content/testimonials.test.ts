import { describe, expect, it } from 'vitest';

import { initials } from '../components/Testimonials';
import { TESTIMONIALS } from './testimonials';

describe('testimonials', () => {
  it('has complete, honest entries', () => {
    for (const t of TESTIMONIALS) {
      expect(t.quote.trim().length).toBeGreaterThan(20);
      expect(t.name.trim().length).toBeGreaterThan(1);
      expect(t.role.trim().length).toBeGreaterThan(1);
      expect(t.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      if (t.rating !== undefined) expect([1, 2, 3, 4, 5]).toContain(t.rating);
      expect(`${t.quote} ${t.name} ${t.role}`).not.toMatch(/todo|lorem|placeholder/i);
    }
  });

  it('makes initials from the first two words of a name', () => {
    expect(initials('Anita Mehta')).toBe('AM');
    expect(initials('  rahul  s  kumar ')).toBe('RS');
    expect(initials('Meera')).toBe('M');
  });
});
