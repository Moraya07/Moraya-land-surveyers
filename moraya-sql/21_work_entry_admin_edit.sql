-- 21_work_entry_admin_edit.sql
-- U5: an admin can edit a pending work entry on the Approvals page.
-- These two columns remember who edited it last and when (shown as "Edited by admin").
-- Safe to re-run. No existing data is changed. Run BEFORE deploying the backend.

alter table public.work_entries
  add column if not exists edited_by uuid references public.employees (id),
  add column if not exists edited_at timestamptz;
