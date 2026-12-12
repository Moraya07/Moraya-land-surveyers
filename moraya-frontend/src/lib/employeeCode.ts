/**
 * Employee ID display. The server makes IDs like EMP-001. Older rows or typed
 * text may look like "EMP1", "emp-7" or "EMP001": show them all the same way,
 * EMP-001. Anything that is not an EMP number is shown as it is.
 */
const EMP_PATTERN = /^EMP-?(\d+)$/i;

export function formatEmployeeCode(code: string | null | undefined): string {
  if (!code) return '';

  const trimmed = code.trim();
  const match = EMP_PATTERN.exec(trimmed);

  if (!match || match[1] === undefined) return trimmed;

  return `EMP-${match[1].replace(/^0+(?=\d)/, '').padStart(3, '0')}`;
}
