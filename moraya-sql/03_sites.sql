-- 03_sites.sql

create table public.sites (
  id                  uuid primary key default gen_random_uuid(),
  sr_no               integer generated always as identity,
  site_date           date not null,
  location            text not null,
  name                text not null,
  client_name         text not null,
  status              text not null default 'ACTIVE'
                        check (status in ('ACTIVE', 'COMPLETED', 'INACTIVE')),
  default_rate_paise  bigint check (default_rate_paise is null or default_rate_paise >= 0),
  status_reason       text,
  created_by          uuid references public.employees (id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- Duplicate guard: same lowercased name + client + location.
create unique index sites_name_client_location_uq
  on public.sites (lower(name), lower(client_name), lower(location));
create index sites_status_idx on public.sites (status);
create index sites_client_idx on public.sites (client_name);
create index sites_sr_no_idx on public.sites (sr_no);

create trigger sites_set_updated_at
  before update on public.sites
  for each row execute function public.set_updated_at();
