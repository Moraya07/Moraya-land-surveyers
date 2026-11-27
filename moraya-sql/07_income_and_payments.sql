-- 07_income_and_payments.sql
-- site_income, invoice_payments (they reference each other, so the second FK is added with ALTER)

create table public.site_income (
  id                   uuid primary key default gen_random_uuid(),
  income_no            text not null unique,
  site_id              uuid not null references public.sites (id),
  income_date          date not null,
  amount_paise         bigint not null check (amount_paise > 0),
  received_paise       bigint not null default 0 check (received_paise >= 0),
  reference            text,
  remarks              text,
  status               text not null default 'PENDING'
                         check (status in ('PENDING', 'RECEIVED', 'PARTIALLY_RECEIVED', 'CANCELLED')),
  invoice_id           uuid references public.invoices (id),
  invoice_payment_id   uuid,
  cancel_reason        text,
  created_by           uuid references public.employees (id),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (received_paise <= amount_paise),
  check (status = 'CANCELLED'
         or (status = 'PENDING' and received_paise = 0)
         or (status = 'RECEIVED' and received_paise = amount_paise)
         or (status = 'PARTIALLY_RECEIVED' and received_paise > 0 and received_paise < amount_paise))
);

create index site_income_site_date_idx on public.site_income (site_id, income_date desc);
create index site_income_status_date_idx on public.site_income (status, income_date desc);
create index site_income_invoice_idx on public.site_income (invoice_id) where invoice_id is not null;

create trigger site_income_set_updated_at
  before update on public.site_income
  for each row execute function public.set_updated_at();

create table public.invoice_payments (
  id             uuid primary key default gen_random_uuid(),
  invoice_id     uuid not null references public.invoices (id),
  payment_date   date not null,
  amount_paise   bigint not null check (amount_paise > 0),
  mode           text not null check (mode in ('CASH', 'BANK_TRANSFER', 'UPI', 'CHEQUE', 'OTHER')),
  reference      text,
  status         text not null default 'ACTIVE' check (status in ('ACTIVE', 'CANCELLED')),
  income_id      uuid not null references public.site_income (id),
  cancel_reason  text,
  created_by     uuid references public.employees (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index invoice_payments_invoice_idx on public.invoice_payments (invoice_id, created_at desc);

create trigger invoice_payments_set_updated_at
  before update on public.invoice_payments
  for each row execute function public.set_updated_at();

alter table public.site_income
  add constraint site_income_invoice_payment_fk
  foreign key (invoice_payment_id) references public.invoice_payments (id);
