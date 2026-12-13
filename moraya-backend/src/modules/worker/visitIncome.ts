import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError, fromSupabaseError } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import { formatInr } from '../../lib/money';
import { nextDocNo } from './repo';

/**
 * Visit rate -> pending site income.
 *
 * When an admin APPROVES a work entry for a site that has a visit rate
 * (`sites.default_rate_paise`), one PENDING site-income record is created for
 * that rate. The admin marks it received on the Income page. One live income
 * per work entry (unique index on `site_income.work_entry_id`).
 *
 * Nothing is created when a worker submits or resubmits: a pending entry has
 * no effect on the site's income, visits or expense.
 *
 * - Called again for the same entry: the same income is kept and, while it is
 *   still PENDING, follows the entry's current site, date and rate.
 * - Once the admin has received (even part of) it, it is never touched again.
 * - Cancelled / rejected / reverted entry: a PENDING income is cancelled with
 *   it (received money is never touched).
 */

export interface VisitWork {
  id: string;
  entryNo: string;
  siteId: string;
  workDate: string;
}

export interface VisitIncomeResult {
  id: string;
  /** True when this call created the income (so a failed submit can undo it). */
  created: boolean;
}

function visitRemarks(entryNo: string): string {
  return `Visit rate for work entry ${entryNo}`;
}

export async function ensureVisitIncome(
  db: SupabaseClient,
  actorId: string,
  work: VisitWork,
): Promise<VisitIncomeResult | null> {
  const { data: site, error: siteError } = await db
    .from('sites')
    .select('id,name,default_rate_paise')
    .eq('id', work.siteId)
    .maybeSingle();

  if (siteError) throw fromSupabaseError(siteError);

  const rate = Number(
    (site as { default_rate_paise?: number | null } | null)
      ?.default_rate_paise ?? 0,
  );

  const { data: existing, error: existingError } = await db
    .from('site_income')
    .select('id,status,site_id,income_date,amount_paise')
    .eq('work_entry_id', work.id)
    .neq('status', 'CANCELLED')
    .maybeSingle();

  if (existingError) throw fromSupabaseError(existingError);

  if (existing) {
    const row = existing as {
      id: string;
      status: string;
      site_id: string;
      income_date: string;
      amount_paise: number;
    };

    if (row.status !== 'PENDING') {
      return { id: row.id, created: false };
    }

    if (rate <= 0) {
      // The site no longer has a visit rate: nothing is due.
      await cancelVisitIncome(db, work.id, 'Site has no visit rate');
      return null;
    }

    if (
      row.site_id !== work.siteId ||
      row.income_date !== work.workDate ||
      Number(row.amount_paise) !== rate
    ) {
      const { error } = await db
        .from('site_income')
        .update({
          site_id: work.siteId,
          income_date: work.workDate,
          amount_paise: rate,
        })
        .eq('id', row.id)
        .eq('status', 'PENDING');

      if (error) throw fromSupabaseError(error);
    }

    return { id: row.id, created: false };
  }

  if (rate <= 0) return null;

  const incomeNo = await nextDocNo(
    db,
    'IN',
    Number(work.workDate.slice(0, 4)),
  );

  const { data: inserted, error } = await db
    .from('site_income')
    .insert({
      income_no: incomeNo,
      site_id: work.siteId,
      income_date: work.workDate,
      amount_paise: rate,
      received_paise: 0,
      status: 'PENDING',
      remarks: visitRemarks(work.entryNo),
      work_entry_id: work.id,
      created_by: actorId,
    })
    .select('id')
    .single();

  if (error) throw fromSupabaseError(error);

  const id = (inserted as { id?: string } | null)?.id;
  if (!id) throw AppError.internal();

  await writeAudit(db, {
    actorId,
    action: 'INCOME_CREATED',
    entityType: 'INCOME',
    entityId: id,
    summary: `Visit rate ${formatInr(rate)} added as pending income ${incomeNo} for work entry ${work.entryNo}`,
    newValue: {
      incomeNo,
      siteId: work.siteId,
      amountPaise: rate,
      status: 'PENDING',
      workEntryId: work.id,
    },
  });

  return { id, created: true };
}

/** Cancels the entry's income if it is still PENDING (received money stays). */
export async function cancelVisitIncome(
  db: SupabaseClient,
  workEntryId: string,
  reason: string,
): Promise<void> {
  const { error } = await db
    .from('site_income')
    .update({ status: 'CANCELLED', cancel_reason: reason })
    .eq('work_entry_id', workEntryId)
    .eq('status', 'PENDING');

  if (error) throw fromSupabaseError(error);
}

/**
 * Undo for an income made a moment ago when the approval that needed it
 * failed. Removes only that row, and only while it is untouched (PENDING, no
 * money received).
 */
export async function deleteCreatedVisitIncome(
  db: SupabaseClient,
  incomeId: string,
): Promise<void> {
  const { error } = await db
    .from('site_income')
    .delete()
    .eq('id', incomeId)
    .eq('status', 'PENDING')
    .eq('received_paise', 0);

  if (error) throw fromSupabaseError(error);
}
