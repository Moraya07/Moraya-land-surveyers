/**
 * Joining date rule: on or after the 18th birthday.
 * Born on 29 February: the 18th birthday is 1 March (the 18th year is never a
 * leap year). The backend uses the same rule (moraya-backend/src/lib/joiningDate.ts).
 */

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** First day the person is 18 (YYYY-MM-DD), or '' when the date of birth is not valid. */
export function eighteenthBirthday(dateOfBirth: string): string {
  if (!isRealDate(dateOfBirth)) return '';

  const year = Number(dateOfBirth.slice(0, 4)) + 18;
  const month = dateOfBirth.slice(5, 7);
  const day = dateOfBirth.slice(8, 10);

  if (month === '02' && day === '29' && !isLeapYear(year)) {
    return `${year}-03-01`;
  }

  return `${year}-${month}-${day}`;
}

/** True when both dates are valid and the joining date is before the 18th birthday. */
export function joinsBefore18(dateOfBirth: string, dateOfJoining: string): boolean {
  const minimum = eighteenthBirthday(dateOfBirth);

  return minimum !== '' && isRealDate(dateOfJoining) && dateOfJoining < minimum;
}
