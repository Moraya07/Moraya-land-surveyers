-- 99_verify.sql  (optional) Run after 01-13 and 15-21 to confirm everything exists.
-- Every row should say ok = true.

select 'tables' as check, count(*) = 16 as ok, count(*) as found
  from information_schema.tables
 where table_schema = 'public'
   and table_name in ('employees','employee_permissions','sites','work_entries','work_entry_versions',
                      'expenses','site_income','salary_records','invoices','invoice_items',
                      'invoice_visit_dates','invoice_payments','settings','audit_logs','doc_counters','salary_advances')
union all
select 'functions', count(*) = 6, count(*)
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('next_doc_no','transition_work_entry','issue_invoice',
                     'record_invoice_payment','cancel_invoice_payment','update_invoice_draft')
union all
select 'rls enabled on all tables', count(*) = 16, count(*)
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
     or (table_name = 'salary_records' and column_name = 'is_auto'));
