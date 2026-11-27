-- 14_seed_main_admin.sql  (run ONCE, after 01-13)
--
-- There is no public sign-up, so the first Main Admin is created by hand.
--
-- STEP 1  Supabase dashboard -> Authentication -> Users -> Add user -> Create new user.
--         Enter the admin's email and password and tick "Auto Confirm User".
-- STEP 2  Edit the four values below, then run this script in the SQL Editor.
-- STEP 3  Log in through the API (POST /api/auth/login) with that email and password.
-- STEP 4  Replace the placeholder Aadhaar: PATCH /api/employees/<your id> with { "aadhaar": "<12 digits>" }.
--         The Worker encrypts and hashes it; SQL cannot (the keys live in the Worker).

do $$
declare
  v_email    text := 'admin@example.com';          -- <<< same email as the Auth user
  v_name     text := 'Main Admin';                 -- <<< your name
  v_dob      date := date '1990-01-01';            -- <<< date of birth
  v_joined   date := current_date;                 -- <<< date of joining
  v_user_id  uuid;
begin
  select id into v_user_id from auth.users where lower(email) = lower(v_email);

  if v_user_id is null then
    raise exception 'No Supabase Auth user with email %. Complete STEP 1 first.', v_email;
  end if;

  insert into public.employees
    (user_id, employee_code, name, aadhaar_enc, aadhaar_hash, aadhaar_last4,
     email, designation, date_of_birth, date_of_joining, role, status, salary_visible)
  values
    (v_user_id, 'MAIN-ADMIN', v_name, 'PLACEHOLDER', 'PLACEHOLDER-' || v_user_id::text, '0000',
     lower(v_email), 'Main Admin', v_dob, v_joined, 'MAIN_ADMIN', 'ACTIVE', false);
end;
$$;
