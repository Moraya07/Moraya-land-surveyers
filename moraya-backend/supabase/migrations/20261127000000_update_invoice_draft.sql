-- Atomic update of a DRAFT invoice and its children (items + visit dates).
-- Fixes: previously the API deleted child rows BEFORE the guarded update, so a
-- concurrent issue (or a failed insert) could leave an invoice without items.
--
-- Returns true  -> invoice updated
--         false -> invoice is not a DRAFT (or does not exist); nothing changed
-- p_items / p_visit_dates = NULL means "keep existing children".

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
  -- The UPDATE takes a row lock, so a concurrent issue/cancel waits and then
  -- re-evaluates status = 'DRAFT'.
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

revoke all on function public.update_invoice_draft(
  uuid, uuid, text, date, date, date, bigint, text, text, jsonb, jsonb
) from public, anon, authenticated;

grant execute on function public.update_invoice_draft(
  uuid, uuid, text, date, date, date, bigint, text, text, jsonb, jsonb
) to service_role;
