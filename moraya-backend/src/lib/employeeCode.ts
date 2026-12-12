// Employee ID rules (Task 9).
// Format: EMP-001 (prefix + at least 3 digits). A new employee gets the LOWEST
// number that is not used by any existing employee row. Employees are never
// hard-deleted (only INACTIVE / REVOKED), so every number ever issued stays
// reserved and an old ID can never clash with old invoices, salary or reports.

export const EMPLOYEE_CODE_PREFIX = 'EMP-';
export const EMPLOYEE_CODE_PAD = 3;

const CODE_PATTERN = /^EMP-(\d+)$/;

export function formatEmployeeCode(n: number): string {
  return `${EMPLOYEE_CODE_PREFIX}${String(n).padStart(EMPLOYEE_CODE_PAD, '0')}`;
}

/** Number part of an EMP-### code, or null if it is not in that format. */
export function parseEmployeeCode(code: string): number | null {
  const match = CODE_PATTERN.exec(code.trim().toUpperCase());

  if (!match || match[1] === undefined) {
    return null;
  }

  const n = Number(match[1]);

  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

/** Lowest unused number, as an EMP-### code. Codes in other formats are ignored. */
export function nextEmployeeCode(existingCodes: readonly string[]): string {
  const used = new Set<number>();

  for (const code of existingCodes) {
    const n = parseEmployeeCode(code);

    if (n !== null) {
      used.add(n);
    }
  }

  let candidate = 1;

  while (used.has(candidate)) {
    candidate += 1;
  }

  return formatEmployeeCode(candidate);
}
