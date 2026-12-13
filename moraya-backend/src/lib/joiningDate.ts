import { isValidDate } from './dates';

/**
 * Joining date rule: an employee can join only on or after their 18th birthday.
 *
 * A person born on 29 February has no 29 February in the 18th year when that
 * year is not a leap year (18 years after a leap year is never one). We use
 * 1 March as the 18th birthday then. This matches the age check on the date
 * of birth (isAdultDate in employees/schemas.ts), which also counts the
 * person as 18 from 1 March.
 */
export const JOINING_AFTER_18_MESSAGE =
  "Joining date must be on or after the employee's 18th birthday.";

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** First day the person is 18 (YYYY-MM-DD), or null when the date is not valid. */
export function eighteenthBirthday(dateOfBirth: string): string | null {
  if (!isValidDate(dateOfBirth)) {
    return null;
  }

  const year = Number(dateOfBirth.slice(0, 4)) + 18;
  const month = dateOfBirth.slice(5, 7);
  const day = dateOfBirth.slice(8, 10);

  if (month === '02' && day === '29' && !isLeapYear(year)) {
    return `${year}-03-01`;
  }

  return `${year}-${month}-${day}`;
}

/** True when the joining date is before the 18th birthday. Invalid dates return false (other rules report them). */
export function joinsBefore18(
  dateOfBirth: string,
  dateOfJoining: string,
): boolean {
  const minimum = eighteenthBirthday(dateOfBirth);

  return (
    minimum !== null &&
    isValidDate(dateOfJoining) &&
    dateOfJoining < minimum
  );
}

/**
 * Update rule. Old employees may already break the rule, so we only check when
 * one of the two dates really changes. The date that is not sent is taken from
 * the stored row. Returns the error message, or null when the update is fine.
 */
export function joiningUpdateError(
  input: { dateOfBirth?: string | undefined; dateOfJoining?: string | undefined },
  stored: { dateOfBirth: string; dateOfJoining: string },
): string | null {
  const changes =
    (input.dateOfBirth !== undefined && input.dateOfBirth !== stored.dateOfBirth) ||
    (input.dateOfJoining !== undefined && input.dateOfJoining !== stored.dateOfJoining);

  if (!changes) {
    return null;
  }

  const dateOfBirth = input.dateOfBirth ?? stored.dateOfBirth;
  const dateOfJoining = input.dateOfJoining ?? stored.dateOfJoining;

  return joinsBefore18(dateOfBirth, dateOfJoining)
    ? JOINING_AFTER_18_MESSAGE
    : null;
}
