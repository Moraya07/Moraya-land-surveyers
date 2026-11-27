-- 04_work_entries.sql
-- work_entries + work_entry_versions

create table public.work_entries (
  id             uuid primary key default gen_random_uuid(),
  entry_no       text not null unique,
  site_id        uuid not null references public.sites (id),
  surveyor_id    uuid not null references public.employees (id),
  assistant_id   uuid references public.employees (id),
  work_date      date not null,
  work_time      time not null,
  remarks        text,
  status         text not null default 'DRAFT'
                   check (status in ('DRAFT', 'PENDING_VERIFICATION', 'VERIFIED',
                                     'CHANGES_REQUESTED', 'REJECTED', 'CANCELLED')),
  version        integer not null default 1,
  review_reason  text,
  submitted_at   timestamptz,
  verified_by    uuid references public.employees (id),
  verified_at    timestamptz,
  created_by     uuid references public.employees (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (assistant_id is null or assistant_id <> surveyor_id)
);

-- Duplicate guard: same surveyor, site, date and time unless cancelled/rejected.
create unique index work_entries_no_duplicate_uq
  on public.work_entries (surveyor_id, site_id, work_date, work_time)
  where status not in ('CANCELLED', 'REJECTED');

create index work_entries_site_date_idx on public.work_entries (site_id, work_date desc);
create index work_entries_surveyor_idx on public.work_entries (surveyor_id, work_date desc);
create index work_entries_assistant_idx on public.work_entries (assistant_id) where assistant_id is not null;
create index work_entries_status_idx on public.work_entries (status, work_date desc);
create index work_entries_pending_idx on public.work_entries (submitted_at) where status = 'PENDING_VERIFICATION';

create trigger work_entries_set_updated_at
  before update on public.work_entries
  for each row execute function public.set_updated_at();

create table public.work_entry_versions (
  id             uuid primary key default gen_random_uuid(),
  work_entry_id  uuid not null references public.work_entries (id) on delete cascade,
  version        integer not null,
  action         text not null,
  snapshot       jsonb not null,
  actor_id       uuid references public.employees (id),
  reason         text,
  created_at     timestamptz not null default now()
);

create index work_entry_versions_entry_idx
  on public.work_entry_versions (work_entry_id, version desc, created_at desc);
