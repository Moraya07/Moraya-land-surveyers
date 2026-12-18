# Database usage manifest (B27, Task 2)

Source of truth for the schema step. Derived from `.from(...)`, `.rpc(...)` and embed strings in `src/`.

## Tables read or written
| Table | Used by | Notes |
|---|---|---|
| employees | auth, employees, users, worker, dashboard, reports, middleware/auth | unique: user_id, employee_code, email, aadhaar_hash. Filter/sort: status, role, name, employee_code, sr_no, date_of_joining, created_at |
| employee_permissions | middleware/auth, employees, users | pk(employee_id, permission). Rows deleted on revoke |
| sites | sites, worker, invoices, reports, dashboard | duplicate check on lower(name)+client_name+location; filter: status, client_name, name, location; sort: sr_no, site_date |
| work_entries | work, verification, worker, sites, dashboard, reports | filter: status, site_id, surveyor_id, assistant_id, work_date, entry_no; sort: work_date, created_at; duplicate check on surveyor+site+work_date+work_time |
| work_entry_versions | work, verification | filter: work_entry_id, sort version desc |
| expenses | expenses, worker, sites, reports | filter: status, site_id, employee_id, category, expense_date; unique work_entry_id (one expense per entry) |
| site_income | income, sites, invoices, reports, dashboard | filter: site_id, status, income_date; invoice_id links payments |
| salary_records | salary, worker, dashboard, reports | unique (employee_id, period_month) where status <> CANCELLED |
| invoices | invoices, export, reports, dashboard | unique invoice_no; filter: status, site_id, invoice_date, client_name |
| invoice_items, invoice_visit_dates | invoices, export | replaced wholesale on draft edit |
| invoice_payments | invoices payments | status ACTIVE/CANCELLED |
| settings | settings, invoices, export | keys: company, bank, invoice |
| website_leads | leads (public) | insert only, via service role. status new/contacted/closed/spam; ip_hash is an HMAC, never the raw IP. RLS on, no policies |
| audit_logs | audit, employees, sites, every write | filter: entity_type, entity_id, action, actor_id, created_at; index suggested on (entity_type, entity_id, created_at desc) |

## PostgREST embeds (relationship hints used)
- `site:sites!site_id(...)`, `surveyor:employees!surveyor_id(...)`, `assistant:employees!assistant_id(...)`
- `employee:employees!employee_id(...)` (expenses, salary_records)
- `expense:expenses(id,expense_no,amount_paise,category,status)` on work_entries (one-to-one)
- `items:invoice_items(...)`, `visit_dates:invoice_visit_dates(visit_date)`
- `invoice:invoices!invoice_id(invoice_no)`, `work_entry:work_entries!work_entry_id(...)`

## RPC functions
| Function | Called from | Error codes the code expects |
|---|---|---|
| next_doc_no(p_prefix, p_year) -> text | worker, income | none |
| transition_work_entry(p_work_entry_id, p_actor_id, p_action, p_reason) -> jsonb | verification, worker | INVALID_STATE, NOT_FOUND, VALIDATION_ERROR |
| issue_invoice(p_invoice_id, p_actor_id) -> jsonb | invoices | INVALID_STATE, VALIDATION_ERROR |
| record_invoice_payment(p_invoice_id, p_actor_id, p_amount_paise, p_payment_date, p_mode, p_reference) -> jsonb {payment, income, invoice} | invoices payments | INVALID_STATE, VALIDATION_ERROR |
| cancel_invoice_payment(p_payment_id, p_actor_id, p_reason) -> jsonb {payment, income, invoice} | invoices payments | INVALID_STATE, NOT_FOUND |
| update_invoice_draft(...) -> boolean (EXTRA, not in A8) | invoices | returns false if invoice is not DRAFT. Migration: supabase/migrations/20261127000000_update_invoice_draft.sql |

## Constraints the code relies on
- employees: unique employee_code, email, aadhaar_hash (DUPLICATE 409 via code 23505)
- salary_records: partial unique (employee_id, period_month) where status <> 'CANCELLED'
- expenses: unique work_entry_id
- invoices: unique invoice_no (assigned only by issue_invoice)
- Status transitions enforced in the database: transition_work_entry, issue_invoice, record/cancel_invoice_payment

## Identity and sequence columns
- sites.sr_no, employees.sr_no: identity
- work_entries.entry_no (WE-YYYY-NNNNN), expenses.expense_no (EX-), site_income.income_no (IN-): from next_doc_no with per-prefix, per-year counters
- invoices.fy + seq + invoice_no (YYYY/YY/PREFIX n): from issue_invoice, resets each 1 April, prefix read from settings.invoice

## Schema handoff
Give the schema step: docs/DB_USAGE.md, docs/CONTRACT_REPORT.md and the Project Bible (Part A).
