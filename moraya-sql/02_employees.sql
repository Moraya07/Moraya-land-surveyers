-- 02_employees.sql
-- employees + employee_permissions

create table public.employees (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null unique references auth.users (id) on delete restrict,
  employee_code    text not null unique,
  sr_no            integer generated always as identity,
  name             text not null,
  aadhaar_enc      text not null,
  aadhaar_hash     text not null unique,
  aadhaar_last4    text not null check (aadhaar_last4 ~ '^[0-9]{4}$'),
  email            text not null,
  designation      text not null,
  date_of_birth    date not null,
  date_of_joining  date not null,
  role             text not null default 'WORKER'
                     check (role in ('MAIN_ADMIN', 'SUB_ADMIN', 'WORKER')),
  status           text not null default 'ACTIVE'
                     check (status in ('ACTIVE', 'INACTIVE', 'REVOKED')),
  salary_visible   boolean not null default false,
  preferences      jsonb not null default '{"language":"en","theme":"light"}'::jsonb,
  status_reason    text,
  created_by       uuid references public.employees (id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create unique index employees_email_lower_uq on public.employees (lower(email));
create index employees_sr_no_idx on public.employees (sr_no);
create index employees_name_idx on public.employees (lower(name));
create index employees_status_role_idx on public.employees (status, role);

-- "MAIN_ADMIN (exactly one ...)": at most one Main Admin row can ever exist.
create unique index employees_single_main_admin_uq
  on public.employees (role) where role = 'MAIN_ADMIN';

create trigger employees_set_updated_at
  before update on public.employees
  for each row execute function public.set_updated_at();

create table public.employee_permissions (
  employee_id  uuid not null references public.employees (id) on delete cascade,
  permission   text not null check (permission in (
                 'employee_management', 'site_management', 'work_expense_view',
                 'verification', 'income_management', 'salary_management',
                 'billing_management', 'report_view', 'export', 'audit_view')),
  granted_by   uuid references public.employees (id),
  granted_at   timestamptz not null default now(),
  primary key (employee_id, permission)
);
