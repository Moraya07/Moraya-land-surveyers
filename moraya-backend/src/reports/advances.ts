import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchRows, type ReportFilters } from './core';

/** An advance is paid early. It is never part of any salary figure. */
export const ADVANCE_NOTE =
  'Advance is shown separately and is not part of salary.';

/** Paying balance = salary total - advance total. Calculated, never stored; it can be negative. */
export function payingBalance(
  salaryTotalPaise: number,
  advanceTotalPaise: number,
): number {
  return salaryTotalPaise - advanceTotalPaise;
}

interface AdvanceEmployee {
  id: string;
  name: string;
  employee_code: string;
  designation: string;
}

export interface AdvanceRow {
  advance_date: string;
  amount_paise: number;
  note: string | null;
  employee: AdvanceEmployee | AdvanceEmployee[] | null;
}

/** Advances for the same whole months that the salary figures cover. */
export async function fetchAdvanceRows(
  db: SupabaseClient,
  filters: ReportFilters,
  employeeId?: string,
): Promise<AdvanceRow[]> {
  const from = `${filters.from.slice(0, 7)}-01`;
  const [year, month] = filters.to.slice(0, 7).split('-').map(Number) as [number, number];
  const to = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);

  return fetchRows<AdvanceRow>(async (rangeFrom, rangeTo) => {
    let query = db
      .from('salary_advances')
      .select('advance_date,amount_paise,note,employee:employees!employee_id!inner(id,name,employee_code,designation)')
      .is('deleted_at', null)
      .gte('advance_date', from)
      .lte('advance_date', to);

    if (employeeId) query = query.eq('employee_id', employeeId);
    if (filters.designation) query = query.eq('employee.designation', filters.designation);

    const result = await query
      .order('advance_date', { ascending: true })
      .order('created_at', { ascending: true })
      .range(rangeFrom, rangeTo);

    return {
      data: result.data as unknown as AdvanceRow[] | null,
      error: result.error,
    };
  });
}
