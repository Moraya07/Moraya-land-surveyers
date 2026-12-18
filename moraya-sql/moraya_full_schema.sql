-- 01_helpers.sql
-- Shared helper functions. Safe to re-run.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Audit rows are immutable (spec: "Audit rows are immutable").
create or replace function public.block_audit_changes()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_logs rows cannot be changed or deleted';
end;
$$;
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
-- 09_settings_and_audit.sql

create table public.settings (
  key         text primary key check (key in ('company', 'bank', 'invoice')),
  value       jsonb not null default '{}'::jsonb,
  updated_by  uuid references public.employees (id),
  updated_at  timestamptz not null default now()
);

create table public.audit_logs (
  id           uuid primary key default gen_random_uuid(),
  actor_id     uuid references public.employees (id),
  action       text not null,
  entity_type  text not null,
  entity_id    text not null,
  summary      text not null,
  old_value    jsonb,
  new_value    jsonb,
  reason       text,
  created_at   timestamptz not null default now()
);

create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id, created_at desc);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_action_idx on public.audit_logs (action);

-- Immutable: no UPDATE or DELETE.
create trigger audit_logs_immutable
  before update or delete on public.audit_logs
  for each row execute function public.block_audit_changes();
-- 10_doc_numbers.sql
-- next_doc_no('WE', 2026) -> 'WE-2026-00001'. Atomic, one counter per (prefix, year).

create table if not exists public.doc_counters (
  prefix   text    not null,
  year     integer not null,
  last_no  integer not null default 0,
  primary key (prefix, year)
);

create or replace function public.next_doc_no(p_prefix text, p_year integer)
returns text
language plpgsql
as $$
declare
  v_no integer;
begin
  if p_prefix is null or p_prefix !~ '^[A-Z]{2,6}$' then
    raise exception 'VALIDATION_ERROR: Invalid document prefix.';
  end if;

  insert into public.doc_counters as c (prefix, year, last_no)
  values (p_prefix, p_year, 1)
  on conflict (prefix, year)
  do update set last_no = c.last_no + 1
  returning c.last_no into v_no;

  return p_prefix || '-' || p_year::text || '-' || lpad(v_no::text, 5, '0');
end;
$$;
-- 11_work_entry_transitions.sql
-- transition_work_entry(work_entry_id, actor_id, action, reason) -> jsonb (updated work_entries row)
--
--   SUBMIT           DRAFT | CHANGES_REQUESTED -> PENDING_VERIFICATION  (version + 1)
--   APPROVE          PENDING_VERIFICATION      -> VERIFIED
--   REQUEST_CHANGES  PENDING_VERIFICATION      -> CHANGES_REQUESTED     (reason required)
--   REJECT           PENDING_VERIFICATION      -> REJECTED              (reason required)
--   CANCEL           DRAFT | PENDING_VERIFICATION | VERIFIED -> CANCELLED (reason required)
--
-- Writes a work_entry_versions row and cascades the status to the linked expense
-- (an expense that was voided/removed stays CANCELLED).
-- Errors: NOT_FOUND, INVALID_STATE, VALIDATION_ERROR.

create or replace function public.transition_work_entry(
  p_work_entry_id uuid,
  p_actor_id      uuid,
  p_action        text,
  p_reason        text
) returns jsonb
language plpgsql
as $$
declare
  w          public.work_entries%rowtype;
  v_new      text;
  v_reason   text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into w from public.work_entries where id = p_work_entry_id for update;

  if not found then
    raise exception 'NOT_FOUND: Work entry was not found.';
  end if;

  if p_action not in ('SUBMIT', 'APPROVE', 'REQUEST_CHANGES', 'REJECT', 'CANCEL') then
    raise exception 'VALIDATION_ERROR: Unknown action.';
  end if;

  if p_action in ('REQUEST_CHANGES', 'REJECT', 'CANCEL') and v_reason is null then
    raise exception 'VALIDATION_ERROR: A reason is required.';
  end if;

  if p_action = 'SUBMIT' then
    if w.status not in ('DRAFT', 'CHANGES_REQUESTED') then
      raise exception 'INVALID_STATE: Only draft or changes-requested entries can be submitted.';
    end if;
    v_new := 'PENDING_VERIFICATION';
    update public.work_entries
       set status = v_new, version = version + 1, submitted_at = now(),
           review_reason = null, verified_by = null, verified_at = null
     where id = w.id;

  elsif p_action = 'APPROVE' then
    if w.status <> 'PENDING_VERIFICATION' then
      raise exception 'INVALID_STATE: Only pending work entries can be reviewed.';
    end if;
    v_new := 'VERIFIED';
    update public.work_entries
       set status = v_new, verified_by = p_actor_id, verified_at = now(), review_reason = null
     where id = w.id;

  elsif p_action = 'REQUEST_CHANGES' then
    if w.status <> 'PENDING_VERIFICATION' then
      raise exception 'INVALID_STATE: Only pending work entries can be reviewed.';
    end if;
    v_new := 'CHANGES_REQUESTED';
    update public.work_entries
       set status = v_new, review_reason = v_reason
     where id = w.id;

  elsif p_action = 'REJECT' then
    if w.status <> 'PENDING_VERIFICATION' then
      raise exception 'INVALID_STATE: Only pending work entries can be reviewed.';
    end if;
    v_new := 'REJECTED';
    update public.work_entries
       set status = v_new, review_reason = v_reason
     where id = w.id;

  else -- CANCEL
    if w.status not in ('DRAFT', 'PENDING_VERIFICATION', 'VERIFIED') then
      raise exception 'INVALID_STATE: This work entry cannot be cancelled.';
    end if;
    v_new := 'CANCELLED';
    update public.work_entries
       set status = v_new, review_reason = v_reason
     where id = w.id;
  end if;

  -- Cascade to the linked expense (never revive an expense that was voided/removed).
  update public.expenses
     set status      = v_new,
         verified_by = case when v_new = 'VERIFIED' then p_actor_id else null end,
         verified_at = case when v_new = 'VERIFIED' then now() else null end,
         void_reason = case when v_new = 'CANCELLED'
                            then coalesce(void_reason, 'Work entry cancelled')
                            else void_reason end
   where work_entry_id = w.id
     and status <> 'CANCELLED';

  select * into w from public.work_entries where id = p_work_entry_id;

  insert into public.work_entry_versions (work_entry_id, version, action, snapshot, actor_id, reason)
  values (w.id, w.version, p_action, to_jsonb(w), p_actor_id, v_reason);

  return to_jsonb(w);
end;
$$;
-- 12_invoice_functions.sql
-- issue_invoice, record_invoice_payment, cancel_invoice_payment, update_invoice_draft
-- Errors use the "CODE: message" convention the API converts to HTTP statuses.

-- ---------------------------------------------------------------------------
-- issue_invoice(invoice_id, actor_id) -> jsonb (the issued invoice row)
-- DRAFT only. Assigns fy, seq and invoice_no like '2026/27/MS 25'.
-- Prefix comes from settings key 'invoice' (default 'MS'); the number resets each 1 April.
-- ---------------------------------------------------------------------------
create or replace function public.issue_invoice(
  p_invoice_id uuid,
  p_actor_id   uuid
) returns jsonb
language plpgsql
as $$
declare
  inv        public.invoices%rowtype;
  v_items    integer;
  v_start    integer;
  v_fy       text;
  v_prefix   text;
  v_seq      integer;
begin
  select * into inv from public.invoices where id = p_invoice_id for update;

  if not found then
    raise exception 'NOT_FOUND: Invoice was not found.';
  end if;

  if inv.status <> 'DRAFT' then
    raise exception 'INVALID_STATE: Only draft invoices can be issued.';
  end if;

  select count(*) into v_items from public.invoice_items where invoice_id = inv.id;

  if v_items = 0 or inv.total_paise <= 0 then
    raise exception 'VALIDATION_ERROR: An invoice needs at least one item and a total above zero.';
  end if;

  -- Indian financial year starts 1 April.
  v_start := case when extract(month from inv.invoice_date) >= 4
                  then extract(year from inv.invoice_date)::integer
                  else extract(year from inv.invoice_date)::integer - 1 end;
  v_fy := v_start::text || '/' || lpad(((v_start + 1) % 100)::text, 2, '0');

  select coalesce(nullif(upper(value ->> 'prefix'), ''), 'MS')
    into v_prefix
    from public.settings where key = 'invoice';
  v_prefix := coalesce(v_prefix, 'MS');

  insert into public.doc_counters as c (prefix, year, last_no)
  values ('INV', v_start, 1)
  on conflict (prefix, year) do update set last_no = c.last_no + 1
  returning c.last_no into v_seq;

  update public.invoices
     set status = 'ISSUED',
         fy = v_fy,
         seq = v_seq,
         invoice_no = v_fy || '/' || v_prefix || ' ' || v_seq::text,
         issued_at = now(),
         issued_by = p_actor_id
   where id = inv.id
   returning * into inv;

  return to_jsonb(inv);
end;
$$;

-- ---------------------------------------------------------------------------
-- record_invoice_payment(...) -> jsonb { payment, income, invoice }
-- Atomically: payment row + RECEIVED site_income row + invoice paid/status update.
-- ---------------------------------------------------------------------------
create or replace function public.record_invoice_payment(
  p_invoice_id   uuid,
  p_actor_id     uuid,
  p_amount_paise bigint,
  p_payment_date date,
  p_mode         text,
  p_reference    text
) returns jsonb
language plpgsql
as $$
declare
  inv        public.invoices%rowtype;
  pay        public.invoice_payments%rowtype;
  inc        public.site_income%rowtype;
  v_income_no text;
  v_year     integer;
begin
  select * into inv from public.invoices where id = p_invoice_id for update;

  if not found then
    raise exception 'NOT_FOUND: Invoice was not found.';
  end if;

  if inv.status not in ('ISSUED', 'PARTIALLY_PAID') then
    raise exception 'INVALID_STATE: Payments can only be recorded on issued invoices.';
  end if;

  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'VALIDATION_ERROR: Payment amount must be above zero.';
  end if;

  if p_amount_paise > inv.total_paise - inv.paid_paise then
    raise exception 'VALIDATION_ERROR: Payment is more than the outstanding amount.';
  end if;

  v_year := extract(year from (now() at time zone 'Asia/Kolkata'))::integer;
  v_income_no := public.next_doc_no('IN', v_year);

  insert into public.site_income
    (income_no, site_id, income_date, amount_paise, received_paise, reference,
     status, invoice_id, created_by)
  values
    (v_income_no, inv.site_id, p_payment_date, p_amount_paise, p_amount_paise,
     coalesce(nullif(btrim(p_reference), ''), inv.invoice_no),
     'RECEIVED', inv.id, p_actor_id)
  returning * into inc;

  insert into public.invoice_payments
    (invoice_id, payment_date, amount_paise, mode, reference, status, income_id, created_by)
  values
    (inv.id, p_payment_date, p_amount_paise, p_mode, nullif(btrim(p_reference), ''),
     'ACTIVE', inc.id, p_actor_id)
  returning * into pay;

  update public.site_income set invoice_payment_id = pay.id
   where id = inc.id
   returning * into inc;

  update public.invoices
     set paid_paise = paid_paise + p_amount_paise,
         status = case when paid_paise + p_amount_paise >= total_paise
                       then 'PAID' else 'PARTIALLY_PAID' end
   where id = inv.id
   returning * into inv;

  return jsonb_build_object(
    'payment', to_jsonb(pay),
    'income',  to_jsonb(inc),
    'invoice', to_jsonb(inv)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- cancel_invoice_payment(payment_id, actor_id, reason) -> jsonb { payment, income, invoice }
-- Reverses record_invoice_payment. Nothing is deleted.
-- ---------------------------------------------------------------------------
create or replace function public.cancel_invoice_payment(
  p_payment_id uuid,
  p_actor_id   uuid,
  p_reason     text
) returns jsonb
language plpgsql
as $$
declare
  pay      public.invoice_payments%rowtype;
  inv      public.invoices%rowtype;
  inc      public.site_income%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_paid   bigint;
begin
  if v_reason is null then
    raise exception 'VALIDATION_ERROR: A reason is required.';
  end if;

  select * into pay from public.invoice_payments where id = p_payment_id;

  if not found then
    raise exception 'NOT_FOUND: Payment was not found.';
  end if;

  -- Lock the invoice first (same order as record_invoice_payment), then re-read the payment.
  select * into inv from public.invoices where id = pay.invoice_id for update;
  select * into pay from public.invoice_payments where id = p_payment_id for update;

  if pay.status <> 'ACTIVE' then
    raise exception 'INVALID_STATE: Only active payments can be cancelled.';
  end if;

  update public.invoice_payments
     set status = 'CANCELLED', cancel_reason = v_reason
   where id = pay.id
   returning * into pay;

  update public.site_income
     set status = 'CANCELLED', cancel_reason = v_reason
   where id = pay.income_id
   returning * into inc;

  v_paid := greatest(inv.paid_paise - pay.amount_paise, 0);

  update public.invoices
     set paid_paise = v_paid,
         status = case when v_paid = 0 then 'ISSUED' else 'PARTIALLY_PAID' end
   where id = inv.id
   returning * into inv;

  return jsonb_build_object(
    'payment', to_jsonb(pay),
    'income',  to_jsonb(inc),
    'invoice', to_jsonb(inv)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- update_invoice_draft(...) -> boolean
-- Atomic update of a DRAFT invoice and its children (items + visit dates).
-- false = invoice is not a DRAFT (or missing); nothing changed.
-- p_items / p_visit_dates = NULL means "keep existing children".
-- (Same as backend supabase/migrations/20261127000000_update_invoice_draft.sql)
-- ---------------------------------------------------------------------------
create or replace function public.update_invoice_draft(
  p_invoice_id      uuid,
  p_site_id         uuid,
  p_client_name     text,
  p_invoice_date    date,
  p_period_from     date,
  p_period_to       date,
  p_total_paise     bigint,
  p_amount_in_words text,
  p_remarks         text,
  p_items           jsonb,
  p_visit_dates     jsonb
) returns boolean
language plpgsql
as $$
declare
  v_updated uuid;
begin
  update public.invoices
     set site_id         = p_site_id,
         client_name     = p_client_name,
         invoice_date    = p_invoice_date,
         period_from     = p_period_from,
         period_to       = p_period_to,
         total_paise     = p_total_paise,
         amount_in_words = p_amount_in_words,
         remarks         = p_remarks
   where id = p_invoice_id
     and status = 'DRAFT'
  returning id into v_updated;

  if v_updated is null then
    return false;
  end if;

  if p_items is not null then
    delete from public.invoice_items where invoice_id = p_invoice_id;

    insert into public.invoice_items
      (invoice_id, line_no, description, quantity, unit, rate_paise, amount_paise)
    select p_invoice_id, x.line_no, x.description, x.quantity, x.unit,
           x.rate_paise, x.amount_paise
      from jsonb_to_recordset(p_items) as x(
        line_no      integer,
        description  text,
        quantity     numeric,
        unit         text,
        rate_paise   bigint,
        amount_paise bigint
      );
  end if;

  if p_visit_dates is not null then
    delete from public.invoice_visit_dates where invoice_id = p_invoice_id;

    insert into public.invoice_visit_dates (invoice_id, visit_date)
    select p_invoice_id, d::date
      from jsonb_array_elements_text(p_visit_dates) as d;
  end if;

  return true;
end;
$$;
-- 13_security_rls.sql
-- The browser never talks to Supabase. Only the Worker does, with the service-role key
-- (which bypasses RLS). So: enable RLS on every table with NO policies (anon/authenticated
-- are denied everything) and allow only service_role to call the functions.

do $$
declare
  t text;
begin
  foreach t in array array[
    'employees', 'employee_permissions', 'sites', 'work_entries', 'work_entry_versions',
    'expenses', 'site_income', 'salary_records', 'invoices', 'invoice_items',
    'invoice_visit_dates', 'invoice_payments', 'settings', 'audit_logs', 'doc_counters'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end;
$$;

revoke all on function public.next_doc_no(text, integer) from public, anon, authenticated;
revoke all on function public.transition_work_entry(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.issue_invoice(uuid, uuid) from public, anon, authenticated;
revoke all on function public.record_invoice_payment(uuid, uuid, bigint, date, text, text) from public, anon, authenticated;
revoke all on function public.cancel_invoice_payment(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.update_invoice_draft(uuid, uuid, text, date, date, date, bigint, text, text, jsonb, jsonb) from public, anon, authenticated;

grant execute on function public.next_doc_no(text, integer) to service_role;
grant execute on function public.transition_work_entry(uuid, uuid, text, text) to service_role;
grant execute on function public.issue_invoice(uuid, uuid) to service_role;
grant execute on function public.record_invoice_payment(uuid, uuid, bigint, date, text, text) to service_role;
grant execute on function public.cancel_invoice_payment(uuid, uuid, text) to service_role;
grant execute on function public.update_invoice_draft(uuid, uuid, text, date, date, date, bigint, text, text, jsonb, jsonb) to service_role;

-- Make PostgREST pick up the new tables and functions immediately.
notify pgrst, 'reload schema';

-- One expense can have many categories (Task 3).
--
-- Design: add expenses.categories text[] (the new source of truth) and KEEP the
-- old expenses.category column as the "primary" (first) category. A trigger
-- keeps the two in sync, so older code/reports that still read or write the
-- single `category` column keep working.
--
--   insert with only `category`   -> categories = {category}
--   insert/update with categories -> category   = categories[1]
--   update of only `category`     -> categories = {category}
--
-- Safe to run once on an existing database. No data is lost: every existing
-- single-category expense is back-filled as a one-item list.

-- 1) column (nullable first so the back-fill can run)
alter table public.expenses
  add column if not exists categories text[];

-- 2) back-fill: old single category -> list of one
update public.expenses
   set categories = array[category]
 where categories is null
    or cardinality(categories) = 0;

-- 3) rules: at least 1, only valid values, no duplicates
create or replace function public.expense_categories_valid(c text[])
returns boolean
language sql
immutable
as $$
  select c is not null
     and cardinality(c) >= 1
     and c <@ array['TRAVEL','FOOD','TRANSPORT','OTHER']::text[]
     and cardinality(c) = cardinality(array(select distinct unnest(c)));
$$;

alter table public.expenses
  alter column categories set not null;

alter table public.expenses
  drop constraint if exists expenses_categories_valid;

alter table public.expenses
  add constraint expenses_categories_valid
  check (public.expense_categories_valid(categories));

-- 4) keep `category` (primary = first) and `categories` in sync
create or replace function public.expenses_sync_categories()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    if new.categories is null or cardinality(new.categories) = 0 then
      new.categories := array[coalesce(new.category, 'OTHER')];
    end if;
  elsif new.categories is not distinct from old.categories
        and new.category is distinct from old.category then
    -- legacy writer changed only the single category
    new.categories := array[new.category];
  end if;

  new.category := new.categories[1];
  return new;
end;
$$;

drop trigger if exists expenses_sync_categories on public.expenses;

create trigger expenses_sync_categories
  before insert or update on public.expenses
  for each row execute function public.expenses_sync_categories();

-- 5) fast "any of its categories matches" filters
create index if not exists expenses_categories_gin_idx
  on public.expenses using gin (categories);

-- ===== 16_salary_multi_entry_advance.sql =====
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


-- ===== 17_employee_code_unique.sql =====
-- Task 9: Employee ID (EMP-001) is generated by the backend (lowest unused number).
-- The backend relies on a UNIQUE constraint on employees.employee_code to stay safe
-- when two employees are created at the same time. The base schema already has it
-- (`employee_code text not null unique`); this makes sure an older database has it too.
-- Safe to run more than once. No data is changed.

do $$
begin
  if not exists (
    select 1
    from pg_index i
    join pg_class t on t.oid = i.indrelid
    join pg_namespace n on n.oid = t.relnamespace
    join pg_attribute a on a.attrelid = t.oid and a.attnum = any (i.indkey)
    where n.nspname = 'public'
      and t.relname = 'employees'
      and a.attname = 'employee_code'
      and i.indisunique
      and i.indnatts = 1
      and i.indpred is null
  ) then
    create unique index employees_employee_code_uq on public.employees (employee_code);
  end if;
end
$$;


-- ===== 18_company_signature.sql =====
-- Task 11: company signature image (shown on invoices and reports).
-- 1) settings gets a 4th key, 'signature' (holds only the file's path, type and time).
-- 2) a private Storage bucket 'company-assets' holds the image file.
-- Safe to run more than once. No existing data is changed.

alter table public.settings drop constraint if exists settings_key_check;

alter table public.settings
  add constraint settings_key_check
  check (key in ('company', 'bank', 'invoice', 'signature'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'company-assets',
  'company-assets',
  false,
  524288,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

-- 20_visit_rate_income.sql
alter table public.site_income
  add column if not exists work_entry_id uuid references public.work_entries (id);

create unique index if not exists site_income_work_entry_uq
  on public.site_income (work_entry_id)
  where work_entry_id is not null and status <> 'CANCELLED';

-- ===== 21_work_entry_admin_edit.sql =====
-- U5: an admin can edit a pending work entry on the Approvals page.
-- These two columns remember who edited it last and when (shown as "Edited by admin").
-- Safe to re-run. No existing data is changed. Run BEFORE deploying the backend.

alter table public.work_entries
  add column if not exists edited_by uuid references public.employees (id),
  add column if not exists edited_at timestamptz;

-- 22_employee_order_columns.sql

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

-- ===== 23_employee_fixed_salary.sql =====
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

-- ===== 26_employee_can_be_assistant.sql =====
-- U10: per-employee switch for being picked as an assistant (default on).
-- Safe to re-run. Run BEFORE deploying the backend.

alter table public.employees
  add column if not exists can_be_assistant boolean not null default true;

notify pgrst, 'reload schema';

-- ===== 27_website_leads.sql =====
-- Enquiries from the public website form. Only the Worker (service-role key) writes here.
-- RLS is on with NO policies, so the browser, anon and authenticated roles can read and write nothing.
-- ip_hash is an HMAC of the visitor IP (secret LEAD_HASH_SECRET). The raw IP is never stored.
-- Safe to re-run. Run BEFORE deploying the backend.

create table if not exists public.website_leads (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  phone       text not null,
  email       text,
  company     text,
  service     text not null,
  location    text not null,
  message     text,
  source_page text,
  utm         jsonb,
  ip_hash     text,
  status      text not null default 'new' check (status in ('new','contacted','closed','spam')),
  created_at  timestamptz not null default now()
);

create index if not exists website_leads_created_at_idx on public.website_leads (created_at desc);

alter table public.website_leads enable row level security;
revoke all on public.website_leads from anon, authenticated;
grant all on public.website_leads to service_role;

notify pgrst, 'reload schema';
