-- 23_employee_fixed_salary.sql
-- U6: fixed monthly salary per employee, repeated automatically each month.
-- Safe to re-run. No existing data is changed. Run BEFORE deploying the backend.

alter table public.employees
  add column if not exists monthly_salary_paise bigint not null default 0
    check (monthly_salary_paise >= 0),
  -- First month that gets an automatic record (set when the fixed salary starts).
  add column if not exists salary_from_month text
    check (salary_from_month is null or salary_from_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');

alter table public.salary_records
  add column if not exists is_auto boolean not null default false;

-- At most one automatic record per employee and month. Manual entries are not limited.
create unique index if not exists salary_records_auto_month_uq
  on public.salary_records (employee_id, period_month)
  where is_auto;

notify pgrst, 'reload schema';
