-- Task 6: many salary entries per employee per month + separate Advance records.
-- Safe to run more than once. Existing salary rows are not changed.

-- 1) Remove the "one salary per employee per month" rule.
drop index if exists public.salary_records_employee_month_uq;
create index if not exists salary_records_employee_month_idx
  on public.salary_records (employee_id, period_month);

-- 2) Advance = amount paid early. NOT part of salary, so it has its own table.
create table if not exists public.salary_advances (
  id            uuid primary key default gen_random_uuid(),
  employee_id   uuid not null references public.employees (id),
  advance_date  date not null,
  amount_paise  bigint not null check (amount_paise > 0),
  note          text check (note is null or char_length(note) <= 300),
  created_by    uuid references public.employees (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  deleted_by    uuid references public.employees (id)
);

create index if not exists salary_advances_employee_date_idx
  on public.salary_advances (employee_id, advance_date desc) where deleted_at is null;
create index if not exists salary_advances_date_idx
  on public.salary_advances (advance_date desc) where deleted_at is null;

drop trigger if exists salary_advances_set_updated_at on public.salary_advances;
create trigger salary_advances_set_updated_at
  before update on public.salary_advances
  for each row execute function public.set_updated_at();

-- Same security as every other table: only the Worker (service_role) can use it.
alter table public.salary_advances enable row level security;
revoke all on public.salary_advances from anon, authenticated;
grant all on public.salary_advances to service_role;

notify pgrst, 'reload schema';
