-- 25_check_joining_after_18.sql  (update U9) -- READ-ONLY CHECK, changes no data
--
-- The app now rejects a NEW or EDITED joining date that is before the employee's
-- 18th birthday. Old employees are NOT changed. Step 1 lists the old rows that
-- break the rule, so you can look at them. Do not auto-fix dates.
--
-- 18th birthday: date of birth + 18 years. For a 29 February birth, 1 March
-- (same rule as the app).

-- STEP 1: employees whose joining date is before their 18th birthday.
select
  e.employee_code,
  e.name,
  e.role,
  e.status,
  e.date_of_birth,
  e.date_of_joining,
  (case
     when extract(month from e.date_of_birth) = 2 and extract(day from e.date_of_birth) = 29
       then (e.date_of_birth + interval '18 years')::date + 1
     else (e.date_of_birth + interval '18 years')::date
   end) as eighteenth_birthday,
  (case
     when extract(month from e.date_of_birth) = 2 and extract(day from e.date_of_birth) = 29
       then (e.date_of_birth + interval '18 years')::date + 1
     else (e.date_of_birth + interval '18 years')::date
   end) - e.date_of_joining as days_too_early
from public.employees e
where e.date_of_joining < (case
        when extract(month from e.date_of_birth) = 2 and extract(day from e.date_of_birth) = 29
          then (e.date_of_birth + interval '18 years')::date + 1
        else (e.date_of_birth + interval '18 years')::date
      end)
order by e.employee_code_num nulls last, e.employee_code;

-- STEP 2 (OPTIONAL, run only after you confirm): database check for new rows only.
-- NOT VALID means old rows are not checked and still load and edit normally;
-- new inserts and updates that change the dates must follow the rule.
-- Note: an update of an old bad row that touches ANY column is also checked by
-- Postgres for NOT VALID constraints on the changed row, so fix or accept those
-- old rows first if you add this. If unsure, skip this step: the API already
-- enforces the rule.
--
-- alter table public.employees
--   add constraint employees_joining_after_18_chk
--   check (date_of_joining >= (case
--     when extract(month from date_of_birth) = 2 and extract(day from date_of_birth) = 29
--       then (date_of_birth + interval '18 years')::date + 1
--     else (date_of_birth + interval '18 years')::date
--   end)) not valid;
