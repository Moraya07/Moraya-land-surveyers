import { describe, expect, it } from 'vitest';
import { safeReturnTo, withReturnTo } from './returnTo';

describe('returnTo', () => {
  it('accepts in-app paths only', () => {
    expect(safeReturnTo('/admin/sites/abc')).toBe('/admin/sites/abc');
    expect(safeReturnTo('https://evil.example')).toBeUndefined();
    expect(safeReturnTo('//evil.example')).toBeUndefined();
    expect(safeReturnTo('/\\evil.example')).toBeUndefined();
    expect(safeReturnTo(null)).toBeUndefined();
    expect(safeReturnTo('')).toBeUndefined();
  });

  it('adds the return target to a path, keeping an existing query', () => {
    expect(withReturnTo('/admin/income/new', '/admin/sites/1')).toBe('/admin/income/new?returnTo=%2Fadmin%2Fsites%2F1');
    expect(withReturnTo('/admin/income/new?siteId=1', '/admin/sites/1')).toBe('/admin/income/new?siteId=1&returnTo=%2Fadmin%2Fsites%2F1');
    expect(withReturnTo('/admin/income/9', undefined)).toBe('/admin/income/9');
  });
});
