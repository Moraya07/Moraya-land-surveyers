-- 22_employee_order_columns.sql
-- Update U2: default order of Employees / Users lists and employee pickers =
--   Main Admin first, then Sub Admins, then Workers; inside each group by the
--   NUMBER part of the Emp ID (EMP-002 before EMP-010), not as text.
-- Two generated columns let the database sort and page correctly. They are
-- calculated from `role` and `employee_code`, so there is nothing to keep in sync.
-- Safe to re-run and safe on existing data (no data is changed).

alter table public.employees
  add column if not exists role_rank smallint
    generated always as (
      case role when 'MAIN_ADMIN' then 1 when 'SUB_ADMIN' then 2 else 3 end
    ) stored;

-- NULL when the code is not in the EMP-<digits> format; such rows sort last.
alter table public.employees
  add column if not exists employee_code_num integer
    generated always as (
      case when employee_code ~ '^EMP-[0-9]{1,9}$'
           then substring(employee_code from 5)::integer
      end
    ) stored;

create index if not exists employees_default_order_idx
  on public.employees (role_rank, employee_code_num, employee_code, id);
