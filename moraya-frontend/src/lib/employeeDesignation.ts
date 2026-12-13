// Employees list: the "Designation" column shows a worker's designation.
// Main Admin and Sub Admin keep showing their role (Main Admin / Sub Admin).

import type { Role } from '../api/types';

export const NO_DESIGNATION = '—';

/** True when the Designation column shows the designation (workers only). */
export function showsDesignation(role: Role): boolean {
  return role === 'WORKER';
}

/** The designation text, or "—" when it is empty. */
export function designationLabel(
  designation: string | null | undefined,
): string {
  const text = designation?.trim();

  return text ? text : NO_DESIGNATION;
}
