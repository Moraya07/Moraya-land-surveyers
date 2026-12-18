# Moraya database schema (Supabase / Postgres)

Built from the backend code (`moraya-backend/src`) and `docs/DB_USAGE.md`. Tested on Postgres 16:
all files run cleanly in order, and the functions were exercised end to end.

## If an older Moraya schema is already in your Supabase project
Run `00_reset_public_schema.sql` FIRST. It deletes every table, view, function and type in the
`public` schema (and all data in them) but keeps your Auth users. It refuses to run until you
change `'NO'` to `'YES'` inside the file. Skip it on a brand-new empty project.

## How to run
Supabase dashboard -> **SQL Editor** -> New query. Paste and run each file **in this order**
(or run `moraya_full_schema.sql` once, which is files 01-13, 15-23, 26 and 27 joined together; file 14 (seed admin) and 99 (verify) are still run on their own):

| # | File | What it does |
|---|------|--------------|
| 00 | 00_reset_public_schema.sql | Only if an old schema exists: wipes `public` (needs YES switch) |
| 01 | 01_helpers.sql | updated_at trigger, audit-immutability trigger function |
| 02 | 02_employees.sql | employees, employee_permissions (only one Main Admin allowed) |
| 03 | 03_sites.sql | sites |
| 04 | 04_work_entries.sql | work_entries, work_entry_versions (duplicate guard) |
| 05 | 05_expenses.sql | expenses (one per work entry) |
| 06 | 06_invoices.sql | invoices, invoice_items, invoice_visit_dates |
| 07 | 07_income_and_payments.sql | site_income, invoice_payments |
| 08 | 08_salary.sql | salary_records |
| 09 | 09_settings_and_audit.sql | settings, audit_logs (immutable) |
| 10 | 10_doc_numbers.sql | doc_counters, next_doc_no() -> WE-2026-00001 |
| 11 | 11_work_entry_transitions.sql | transition_work_entry() |
| 12 | 12_invoice_functions.sql | issue_invoice, record/cancel_invoice_payment, update_invoice_draft |
| 13 | 13_security_rls.sql | RLS on, anon/authenticated denied, service_role only |
| 15 | 15_expense_multi_category.sql | expenses.categories (many per expense), back-fill, sync trigger. Run after 05 (already included in `moraya_full_schema.sql`). Same file as `moraya-backend/supabase/migrations/20261211000000_expense_multi_category.sql` |
| 16 | 16_salary_multi_entry_advance.sql | Many salary entries per month + `salary_advances` table. Run after 08 (already included in `moraya_full_schema.sql`). Same file as `moraya-backend/supabase/migrations/20261212000000_salary_multi_entry_advance.sql` |
| 17 | 17_employee_code_unique.sql | Makes sure `employees.employee_code` is UNIQUE (needed for the auto EMP-### ID). Already true in the base schema. Already included in `moraya_full_schema.sql`. Same file as `moraya-backend/supabase/migrations/20261213000000_employee_code_unique.sql` |
| 18 | 18_company_signature.sql | Adds the `signature` settings key and the private Storage bucket `company-assets` for the signature image. Run after 09 (already included in `moraya_full_schema.sql`). Same file as `moraya-backend/supabase/migrations/20261214000000_company_signature.sql` |
| 19 | 19_admin_self_review.sql | Removes the "cannot review your own submission" check from `transition_work_entry()` (admins may approve their own entries). Already included in `moraya_full_schema.sql`. Same file as `moraya-backend/supabase/migrations/20261215000000_admin_self_review.sql` |
| 20 | 20_visit_rate_income.sql | Adds `site_income.work_entry_id` (+ unique index) so a submitted work entry can create a PENDING income for the site's visit rate. Already included in `moraya_full_schema.sql`. Same file as `moraya-backend/supabase/migrations/20261216000000_visit_rate_income.sql` |
| 21 | 21_fix_unapproved_visit_income.sql | **Manual one-time data fix** (update U1): cancels PENDING visit-income rows of work entries that are not approved yet. Has a SELECT to review first, then the UPDATE. Data only, so it is not a migration and not in `moraya_full_schema.sql` |
| 21 | 21_work_entry_admin_edit.sql | Adds `work_entries.edited_by` and `edited_at` (who edited a pending entry in Approvals, and when). Already included in `moraya_full_schema.sql`. Same file as `moraya-backend/supabase/migrations/20261217000001_work_entry_admin_edit.sql` |
| 22 | 22_employee_order_columns.sql | Update U2: adds generated columns `employees.role_rank` and `employee_code_num` so Employees / Users / pickers sort Main Admin, Sub Admins, Workers, then by Emp ID number, with correct paging. Safe on existing data. Already included in `moraya_full_schema.sql`. Same file as `moraya-backend/supabase/migrations/20261217000000_employee_order_columns.sql` |
| 23 | 23_employee_fixed_salary.sql | Update U6: adds `employees.monthly_salary_paise`, `salary_from_month` and `salary_records.is_auto` (fixed salary repeated each month). Already included in `moraya_full_schema.sql`. Same file as `moraya-backend/supabase/migrations/20261218000000_employee_fixed_salary.sql` |
| 24 | 24_backfill_fixed_salary.sql | **Optional manual data fill** (update U6): copies each employee's latest salary into the fixed salary. SELECT first, then UPDATE. Not a migration |
| 25 | 25_check_joining_after_18.sql | **Read-only check** (update U9): lists employees whose joining date is before their 18th birthday (old data, not changed). Optional commented constraint for new rows only. Not a migration |
| 26 | 26_employee_can_be_assistant.sql | Update U10: adds `employees.can_be_assistant` (default true). Turn it off for people who must not be picked as an assistant; the main admin can never be one. Same file as `moraya-backend/supabase/migrations/20261219000000_employee_can_be_assistant.sql` |
| 27 | 27_website_leads.sql | Website task T14: adds `website_leads` (enquiries from the public website form), RLS on with no policies, service role only. Run BEFORE deploying the backend. Already included in `moraya_full_schema.sql`. Same file as `moraya-backend/supabase/migrations/20261220000000_website_leads.sql` |
| 14 | 14_seed_main_admin.sql | **Edit first**, then run once: creates the first Main Admin |
| 99 | 99_verify.sql | Optional check: expect 17 tables, 6 functions, RLS on 17 |

Run the files only once on an empty project (they use plain `create table`). To start over,
Database -> reset, or drop the tables first.

## First Main Admin
Read the steps at the top of `14_seed_main_admin.sql`: create the user in
Authentication -> Users (tick Auto Confirm), edit the email/name/dates, run the file,
then set the real Aadhaar through the API (`PATCH /api/employees/<id>`).

## Notes
- Only the Worker (service-role key) touches the database; RLS blocks everyone else.
- `update_invoice_draft` is also in `moraya-backend/supabase/migrations/`. Do not run both.
- Deviations from the Project Bible: extra table `doc_counters` (needed for numbering) and
  `invoices.issued_by`, `invoice_payments.created_by`.
- Settings are seeded by nothing: the API applies defaults when a key is missing.
