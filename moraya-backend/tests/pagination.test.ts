import { describe, expect, it } from 'vitest';

import {
  parsePagination,
  parseSort,
} from '../src/lib/pagination';

describe('pagination helpers', () => {
  describe('parsePagination', () => {
    it('uses the default page and page size', () => {
      expect(parsePagination({})).toEqual({
        page: 1,
        pageSize: 25,
        from: 0,
        to: 24,
      });
    });

    it('caps page size at 100', () => {
      expect(
        parsePagination({
          page: '1',
          pageSize: '100',
        }),
      ).toEqual({
        page: 1,
        pageSize: 100,
        from: 0,
        to: 99,
      });
    });

    it('falls back for invalid page and page size values', () => {
      expect(
        parsePagination({
          page: 'invalid',
          pageSize: '101',
        }),
      ).toEqual({
        page: 1,
        pageSize: 25,
        from: 0,
        to: 24,
      });
    });

    it('calculates the correct range for page two', () => {
      expect(
        parsePagination({
          page: '2',
          pageSize: '25',
        }),
      ).toEqual({
        page: 2,
        pageSize: 25,
        from: 25,
        to: 49,
      });
    });
  });

  describe('parseSort', () => {
    const fallback = {
      field: 'created_at',
      dir: 'desc' as const,
    };

    it('uses the requested allowed sort field', () => {
      expect(
        parseSort(
          { sort: 'name:asc' },
          ['name', 'created_at'],
          fallback,
        ),
      ).toEqual({
        field: 'name',
        dir: 'asc',
      });
    });

    it('ignores an unknown sort field', () => {
      expect(
        parseSort(
          { sort: 'unknown:asc' },
          ['name', 'created_at'],
          fallback,
        ),
      ).toEqual(fallback);
    });

    it('ignores an invalid sort direction', () => {
      expect(
        parseSort(
          { sort: 'name:sideways' },
          ['name', 'created_at'],
          fallback,
        ),
      ).toEqual(fallback);
    });
  });
});