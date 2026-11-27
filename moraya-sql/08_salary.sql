-- 08_salary.sql

create table public.salary_records (
  id                uuid primary key default gen_random_uuid(),
  employee_id       uuid not null references public.employees (id),
  period_month      text not null check (period_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  amount_paise      bigint not null check (amount_paise >= 0),
  paid_amount_paise bigint not null default 0 check (paid_amount_paise >= 0),
  credited_date     date,
  status            text not null default 'PENDING'
                      check (status in ('PENDING', 'PAID', 'PARTIALLY_PAID', 'CANCELLED')),
  remarks           text,
  cancel_reason     text,
  created_by        uuid references public.employees (id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (paid_amount_paise <= amount_paise)
);

-- One active record per employee and month.
create unique index salary_records_employee_month_uq
  on public.salary_records (employee_id, period_month)
  where status <> 'CANCELLED';
create index salary_records_month_idx on public.salary_records (period_month desc);
create index salary_records_status_idx on public.salary_records (status);

create trigger salary_records_set_updated_at
  before update on public.salary_records
  for each row execute function public.set_updated_at();
