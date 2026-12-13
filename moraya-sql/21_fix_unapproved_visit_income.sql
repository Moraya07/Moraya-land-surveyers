-- 21_fix_unapproved_visit_income.sql
-- ONE-TIME DATA FIX for update U1 (visit-rate income only after approval).
--
-- Before U1, a visit rate became PENDING site income as soon as a worker
-- submitted the entry. Now it is created only when an admin approves the entry.
-- This script cancels the PENDING visit-income rows of entries that are not
-- approved yet. When such an entry is approved later, the backend creates the
-- income again at that moment.
--
-- It changes DATA only (no table or column change), so it is NOT part of the
-- migrations folder and NOT part of moraya_full_schema.sql. Run it by hand.
--
-- Safe to re-run: a second run finds nothing to change.
-- Money that was already received is never touched (status must be PENDING).
-- Run it AFTER deploying the U1 backend, or before; the order does not matter.

-- ============================================================
-- STEP 1 - LOOK FIRST (read only). Run this alone and check the rows.
-- ============================================================
select i.income_no,
       i.amount_paise,
       i.income_date,
       s.name          as site,
       w.entry_no,
       w.status        as work_status
  from public.site_income i
  join public.work_entries w on w.id = i.work_entry_id
  join public.sites s        on s.id = i.site_id
 where i.status = 'PENDING'
   and i.received_paise = 0
   and w.status <> 'VERIFIED'
 order by i.income_date, i.income_no;

-- ============================================================
-- STEP 2 - THE CHANGE. Run only after Step 1 looks right.
-- Cancels those rows and writes one audit row for each, in one statement.
-- ============================================================
with fixed as (
  update public.site_income i
     set status        = 'CANCELLED',
         cancel_reason = 'Visit income is created only after the work entry is approved'
    from public.work_entries w
   where w.id = i.work_entry_id
     and i.status = 'PENDING'
     and i.received_paise = 0
     and w.status <> 'VERIFIED'
  returning i.id, i.income_no, i.amount_paise, w.entry_no, w.status as work_status
)
insert into public.audit_logs (actor_id, action, entity_type, entity_id, summary, old_value, new_value, reason)
select null,
       'INCOME_CANCELLED',
       'INCOME',
       f.id::text,
       'Pending visit income ' || f.income_no || ' cancelled: work entry ' || f.entry_no || ' is not approved yet',
       jsonb_build_object('status', 'PENDING', 'amountPaise', f.amount_paise),
       jsonb_build_object('status', 'CANCELLED', 'workStatus', f.work_status),
       'U1 data fix'
  from fixed f;

-- ============================================================
-- STEP 3 - CHECK (read only). Expect 0 rows.
-- ============================================================
select i.income_no, w.entry_no, w.status
  from public.site_income i
  join public.work_entries w on w.id = i.work_entry_id
 where i.status in ('PENDING', 'PARTIALLY_RECEIVED')
   and w.status <> 'VERIFIED';
