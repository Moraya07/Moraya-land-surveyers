-- 26_employee_can_be_assistant.sql  (update U10)
-- Per-employee switch: may this person be picked as an assistant on a work entry?
-- Main admins can never be assistants (enforced in the API). Everyone else is
-- allowed by default, so nothing changes for existing employees.
-- Safe to re-run. Run BEFORE deploying the backend.

alter table public.employees
  add column if not exists can_be_assistant boolean not null default true;

notify pgrst, 'reload schema';
