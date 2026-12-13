// Default order of people lists (Employees, Users, employee pickers):
// Main Admin first, then Sub Admins, then Workers. Inside each group the
// NUMBER part of the Emp ID counts (EMP-002 before EMP-010), not the text.
// The database does the sorting (generated columns role_rank and
// employee_code_num, see 22_employee_order_columns.sql) so paging stays correct.
// Codes that are not in EMP-<digits> format come last in their group; the last
// two keys make the order the same on every page.

interface Orderable<T> {
  order(
    column: string,
    options?: { ascending?: boolean; nullsFirst?: boolean },
  ): T;
}

export const DEFAULT_EMPLOYEE_ORDER = [
  { column: 'role_rank', ascending: true },
  { column: 'employee_code_num', ascending: true, nullsFirst: false },
  { column: 'employee_code', ascending: true },
  { column: 'id', ascending: true },
] as const;

export function applyDefaultEmployeeOrder<T extends Orderable<T>>(query: T): T {
  let ordered = query;

  for (const { column, ...options } of DEFAULT_EMPLOYEE_ORDER) {
    ordered = ordered.order(column, options);
  }

  return ordered;
}
