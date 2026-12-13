import { describe, expect, it } from 'vitest';
import { eighteenthBirthday, joinsBefore18 } from './joiningDate';

describe('eighteenthBirthday', () => {
  it('adds 18 years', () => {
    expect(eighteenthBirthday('2000-05-10')).toBe('2018-05-10');
  });

  it('uses 1 March for a 29 February birth', () => {
    expect(eighteenthBirthday('2004-02-29')).toBe('2022-03-01');
  });

  it('is empty for an empty or invalid date of birth', () => {
    expect(eighteenthBirthday('')).toBe('');
    expect(eighteenthBirthday('2001-02-30')).toBe('');
  });
});

describe('joinsBefore18', () => {
  it('allows the 18th birthday and later', () => {
    expect(joinsBefore18('2000-05-10', '2018-05-10')).toBe(false);
    expect(joinsBefore18('2000-05-10', '2020-01-01')).toBe(false);
  });

  it('rejects the day before', () => {
    expect(joinsBefore18('2000-05-10', '2018-05-09')).toBe(true);
  });

  it('leap-day birth: 28 Feb is too early, 1 Mar is fine', () => {
    expect(joinsBefore18('2004-02-29', '2022-02-28')).toBe(true);
    expect(joinsBefore18('2004-02-29', '2022-03-01')).toBe(false);
  });

  it('does not judge while a date is missing', () => {
    expect(joinsBefore18('', '2018-05-09')).toBe(false);
    expect(joinsBefore18('2000-05-10', '')).toBe(false);
  });
});
