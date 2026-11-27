# Moraya database schema (Supabase / Postgres)

Built from the backend code (`moraya-backend/src`) and `docs/DB_USAGE.md`. Tested on Postgres 16:
all files run cleanly in order, and the functions were exercised end to end.

## If an older Moraya schema is already in your Supabase project
Run `00_reset_public_schema.sql` FIRST. It deletes every table, view, function and type in the
`public` schema (and all data in them) but keeps your Auth users. It refuses to run until you
change `'NO'` to `'YES'` inside the file. Skip it on a brand-new empty project.

## How to run
Supabase dashboard -> **SQL Editor** -> New query. Paste and run each file **in this order**
(or run `moraya_full_schema.sql` once, which is files 01-13 joined together):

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
| 14 | 14_seed_main_admin.sql | **Edit first**, then run once: creates the first Main Admin |
| 99 | 99_verify.sql | Optional check: expect 15 tables, 6 functions, RLS on 15 |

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
