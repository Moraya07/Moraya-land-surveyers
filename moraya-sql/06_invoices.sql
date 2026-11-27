-- 06_invoices.sql
-- invoices, invoice_items, invoice_visit_dates

create table public.invoices (
  id               uuid primary key default gen_random_uuid(),
  invoice_no       text unique,
  fy               text,
  seq              integer,
  client_name      text not null,
  site_id          uuid not null references public.sites (id),
  invoice_date     date not null,
  period_from      date,
  period_to        date,
  status           text not null default 'DRAFT'
                     check (status in ('DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'CANCELLED')),
  total_paise      bigint not null default 0 check (total_paise >= 0),
  paid_paise       bigint not null default 0 check (paid_paise >= 0),
  amount_in_words  text not null default '',
  remarks          text,
  cancel_reason    text,
  issued_at        timestamptz,
  issued_by        uuid references public.employees (id),
  created_by       uuid references public.employees (id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (paid_paise <= total_paise),
  check (period_from is null or period_to is null or period_from <= period_to)
);

-- Numbering: one sequence per financial year.
create unique index invoices_fy_seq_uq on public.invoices (fy, seq) where seq is not null;
create index invoices_status_date_idx on public.invoices (status, invoice_date desc);
create index invoices_site_idx on public.invoices (site_id, invoice_date desc);
create index invoices_client_idx on public.invoices (client_name);

create trigger invoices_set_updated_at
  before update on public.invoices
  for each row execute function public.set_updated_at();

create table public.invoice_items (
  id            uuid primary key default gen_random_uuid(),
  invoice_id    uuid not null references public.invoices (id) on delete cascade,
  line_no       integer not null check (line_no >= 1),
  description   text not null,
  quantity      numeric(12, 2) not null check (quantity > 0),
  unit          text not null default 'VISIT',
  rate_paise    bigint not null check (rate_paise >= 0),
  amount_paise  bigint not null check (amount_paise >= 0),
  unique (invoice_id, line_no)
);

create table public.invoice_visit_dates (
  invoice_id  uuid not null references public.invoices (id) on delete cascade,
  visit_date  date not null,
  primary key (invoice_id, visit_date)
);
