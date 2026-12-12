-- 20_visit_rate_income.sql
-- Task 24: a submitted work entry creates a PENDING site income for the site's visit rate.
-- This links that income to its work entry (one live income per work entry).
-- Safe to re-run. Run BEFORE deploying the backend.

alter table public.site_income
  add column if not exists work_entry_id uuid references public.work_entries (id);

create unique index if not exists site_income_work_entry_uq
  on public.site_income (work_entry_id)
  where work_entry_id is not null and status <> 'CANCELLED';
