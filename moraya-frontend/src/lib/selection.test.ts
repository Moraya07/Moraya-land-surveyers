import { describe, expect, it } from 'vitest';
import { addIds, headerState, toggleId } from './selection';

describe('toggleId', () => {
  it('adds and removes an id', () => {
    expect(toggleId(['a'], 'b', true)).toEqual(['a', 'b']);
    expect(toggleId(['a', 'b'], 'a', false)).toEqual(['b']);
  });

  it('never adds the same id twice', () => {
    expect(toggleId(['a'], 'a', true)).toEqual(['a']);
  });

  it('refuses a new id at the limit but still allows removing', () => {
    expect(toggleId(['a', 'b'], 'c', true, 2)).toEqual(['a', 'b']);
    expect(toggleId(['a', 'b'], 'a', false, 2)).toEqual(['b']);
  });
});

describe('addIds', () => {
  it('keeps the order and skips ids already selected', () => {
    expect(addIds(['b'], ['a', 'b', 'c'])).toEqual(['b', 'a', 'c']);
  });

  it('stops at the limit', () => {
    expect(addIds([], ['a', 'b', 'c'], 2)).toEqual(['a', 'b']);
    expect(addIds(['z'], ['a', 'b', 'c'], 2)).toEqual(['z', 'a']);
  });
});

describe('headerState', () => {
  it('is none when nothing, or no row, is selected', () => {
    expect(headerState([], ['a'])).toBe('none');
    expect(headerState(['a', 'b'], [])).toBe('none');
  });

  it('is some when part of the rows are selected', () => {
    expect(headerState(['a', 'b'], ['a'])).toBe('some');
  });

  it('is all when every selectable row is selected', () => {
    expect(headerState(['a', 'b'], ['b', 'a'])).toBe('all');
  });

  it('ignores selected ids that are not on this page', () => {
    expect(headerState(['a', 'b'], ['x'])).toBe('none');
    expect(headerState(['a', 'b'], ['a', 'b', 'x'])).toBe('all');
  });
});
