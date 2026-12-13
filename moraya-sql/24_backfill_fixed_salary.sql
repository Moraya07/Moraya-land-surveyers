-- 24_backfill_fixed_salary.sql
-- OPTIONAL one-time data fill (update U6). Run by hand, AFTER 23.
-- Copies each active employee's latest salary record into the new fixed salary,
-- so the admin does not have to type every amount again.
-- Not a migration and not part of moraya_full_schema.sql.
-- Safe to re-run: employees who already have a fixed salary are left alone.

-- ============================================================
-- STEP 1 - LOOK FIRST (read only). Run this alone and check every amount.
-- If entries_in_month is more than 1, the latest one may be a bonus or a part
-- payment. Set those employees by hand on the Salary page instead.
-- ============================================================
with latest as (
  select distinct on (r.employee_id)
         r.employee_id, r.period_month, r.amount_paise,
         count(*) over (partition by r.employee_id, r.period_month) as entries_in_month
    from public.salary_records r
   where r.status <> 'CANCELLED' and r.amount_paise > 0
   order by r.employee_id, r.period_month desc, r.created_at desc
)
select e.employee_code, e.name, l.period_month as from_record_of,
       l.amount_paise / 100.0 as new_fixed_salary_rupees, l.entries_in_month
  from latest l
  join public.employees e on e.id = l.employee_id
 where e.status = 'ACTIVE' and e.monthly_salary_paise = 0
 order by e.employee_code;

-- ============================================================
-- STEP 2 - THE CHANGE. Run only after Step 1 looks right.
-- Writes one audit row for each employee, in the same statement.
-- ============================================================
with latest as (
  select distinct on (r.employee_id) r.employee_id, r.amount_paise
    from public.salary_records r
   where r.status <> 'CANCELLED' and r.amount_paise > 0
   order by r.employee_id, r.period_month desc, r.created_at desc
),
filled as (
  update public.employees e
     set monthly_salary_paise = l.amount_paise,
         salary_from_month = to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM')
    from latest l
   where e.id = l.employee_id
     and e.status = 'ACTIVE'
     and e.monthly_salary_paise = 0
  returning e.id, e.name, e.monthly_salary_paise
)
insert into public.audit_logs (actor_id, action, entity_type, entity_id, summary, old_value, new_value, reason)
select null, 'SALARY_FIXED_UPDATED', 'EMPLOYEE', f.id::text,
       'Fixed salary of ' || f.name || ' filled from the latest salary record',
       jsonb_build_object('monthlySalaryPaise', 0),
       jsonb_build_object('monthlySalaryPaise', f.monthly_salary_paise),
       'U6 backfill'
  from filled f;
