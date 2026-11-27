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
