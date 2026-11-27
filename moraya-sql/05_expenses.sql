-- 05_expenses.sql
-- One expense per work entry. Status mirrors the work entry; CANCELLED = void.
-- ON DELETE CASCADE exists only so the API can compensate a failed create request
-- (delete the just-created work entry). The API never hard-deletes otherwise.

create table public.expenses (
  id             uuid primary key default gen_random_uuid(),
  expense_no     text not null unique,
  work_entry_id  uuid not null unique references public.work_entries (id) on delete cascade,
  employee_id    uuid not null references public.employees (id),
  site_id        uuid not null references public.sites (id),
  expense_date   date not null,
  amount_paise   bigint not null check (amount_paise > 0),
  category       text not null default 'OTHER'
                   check (category in ('TRAVEL', 'FOOD', 'TRANSPORT', 'OTHER')),
  remarks        text,
  status         text not null default 'DRAFT'
                   check (status in ('DRAFT', 'PENDING_VERIFICATION', 'VERIFIED',
                                     'CHANGES_REQUESTED', 'REJECTED', 'CANCELLED')),
  void_reason    text,
  verified_by    uuid references public.employees (id),
  verified_at    timestamptz,
  created_by     uuid references public.employees (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index expenses_site_date_idx on public.expenses (site_id, expense_date desc);
create index expenses_employee_idx on public.expenses (employee_id, expense_date desc);
create index expenses_status_date_idx on public.expenses (status, expense_date desc);

create trigger expenses_set_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();
