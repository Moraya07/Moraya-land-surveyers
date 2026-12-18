-- 99_verify.sql  (optional) Run after 01-13, 15-23, 26 and 27 to confirm everything exists.
-- Every row should say ok = true.

select 'tables' as check, count(*) = 17 as ok, count(*) as found
  from information_schema.tables
 where table_schema = 'public'
   and table_name in ('employees','employee_permissions','sites','work_entries','work_entry_versions',
                      'expenses','site_income','salary_records','invoices','invoice_items',
                      'invoice_visit_dates','invoice_payments','settings','audit_logs','doc_counters','salary_advances','website_leads')
union all
select 'functions', count(*) = 6, count(*)
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('next_doc_no','transition_work_entry','issue_invoice',
                     'record_invoice_payment','cancel_invoice_payment','update_invoice_draft')
union all
select 'rls enabled on all tables', count(*) = 17, count(*)
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
union all
select 'employee order columns (22)', count(*) = 2, count(*)
  from information_schema.columns
 where table_schema = 'public' and table_name = 'employees'
   and column_name in ('role_rank', 'employee_code_num')
union all
select 'work_entries edited_by / edited_at (21)', count(*) = 2, count(*)
  from information_schema.columns
 where table_schema = 'public' and table_name = 'work_entries'
   and column_name in ('edited_by', 'edited_at')
union all
select 'fixed salary columns (23)', count(*) = 3, count(*)
  from information_schema.columns
 where table_schema = 'public'
   and ((table_name = 'employees' and column_name in ('monthly_salary_paise', 'salary_from_month'))
     or (table_name = 'salary_records' and column_name = 'is_auto'))
union all
select 'website_leads columns (27)', count(*) = 13, count(*)
  from information_schema.columns
 where table_schema = 'public' and table_name = 'website_leads'
   and column_name in ('id','name','phone','email','company','service','location','message',
                       'source_page','utm','ip_hash','status','created_at')
union all
select 'website_leads has no policies (27)', count(*) = 0, count(*)
  from pg_policies where schemaname = 'public' and tablename = 'website_leads';
