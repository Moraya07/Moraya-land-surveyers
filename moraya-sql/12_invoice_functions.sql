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
