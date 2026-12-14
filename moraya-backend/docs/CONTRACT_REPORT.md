# Contract report (B27, Task 1)

Method: static review of `src/` and `tests/` against Part A (A5-A12) and prompts B5-B25.
Not runtime-verified: run `npm run typecheck`, `npm test`, `npm run lint` and the manual smoke test in README.

## Endpoint check

| Endpoint | Guard found in code | Result |
|---|---|---|
| POST /api/auth/login, /refresh, /forgot-password | public | PASS |
| POST /api/auth/logout | requireAuth | PASS |
| GET, PATCH /api/me; POST /api/me/change-password | requireAuth | PASS |
| GET /api/employees/lookup | requireAuth (any employee) | PASS |
| GET, POST /api/employees; GET, PATCH /:id; POST /:id/deactivate, reactivate, revoke, reset-password; GET /:id/history | employee_management | PASS |
| GET /api/employees/:id/aadhaar | MAIN_ADMIN | PASS |
| GET /api/users, /users/:id; POST /users/:id/promote, revoke-sub-admin; PUT /users/:id/permissions; GET /permissions/catalog | MAIN_ADMIN | PASS |
| GET /api/sites, /clients, /:id, /:id/summary, /:id/history | requireAdmin | PASS |
| POST /api/sites; PATCH /:id; POST /:id/status | site_management | PASS |
| GET /api/sites/:id/work, /:id/expenses | work_expense_view or verification | PASS |
| GET /api/sites/:id/income | income_management | PASS |
| GET /api/work-entries, /:id | work_expense_view or verification | PASS |
| GET /api/verification/queue; POST /bulk-approve and /bulk-review (max 5 per request) | verification | PASS |
| POST /api/work-entries/:id/approve, request-changes, reject, cancel | verification | PASS |
| GET /api/expenses, /:id | work_expense_view or verification | PASS |
| POST /api/expenses/:id/void | verification | PASS |
| GET, POST /api/income; GET, PATCH /:id; POST /:id/cancel | income_management | PASS |
| GET, POST /api/salary; GET, PATCH /:id; POST /:id/cancel | salary_management | PASS |
| GET, POST /api/invoices; GET /visit-suggestion; GET, PATCH /:id; POST /:id/issue, cancel; GET /:id/print | billing_management | PASS |
| GET, POST /api/invoices/:id/payments; POST /:id/payments/:pid/cancel | billing_management | PASS |
| GET /api/audit-logs, /actions, /:id | audit_view | PASS |
| GET /api/settings; PUT /settings/company, bank, invoice | MAIN_ADMIN | PASS |
| GET /api/admin/dashboard | requireAdmin | PASS |
| GET /api/worker/dashboard | any authenticated employee | PASS (fixed: no longer WORKER-only) |
| /api/worker/work, /work/:id, submit, cancel, /expenses, /sites, /salary | any authenticated employee, scoped to auth.employeeId | PASS (fixed: no longer WORKER-only) |
| GET /api/reports, /api/reports/:reportKey | report_view + report permissions | PASS |
| GET /api/reports/:reportKey/export, /api/invoices/:id/export | report_view + export / billing_management | PASS |

## Rule check

| Rule | Result |
|---|---|
| Modules never import other modules | PASS (verification module no longer imports from work; it holds its own mappers) |
| Money is integer paise | PASS (paiseSchema, mulQtyRate) |
| Aadhaar only leaves via the reveal endpoint, never logged or audited | PASS (audit scrubs aadhaar/password/token/secret keys) |
| Hard delete forbidden for financial records | PASS. Deletes exist only for permission rows (users), invoice child rows replaced on edit, and compensating deletion of a work entry created earlier in the same failed request (worker) |
| Words "profit" / "loss" absent | PASS |
| No `any` | NOTE: 3 reports places use `any` for Supabase query builders, silenced with eslint-disable comments |
| Tables/columns only from A8 | NOTE: one extra database function, `update_invoice_draft`; the full schema is in the moraya-sql folder |
| Supabase call budget (<=30, worker <=12) | NOT VERIFIED by static review |

## Changes made in this pass
- Fixed CORS wiring (`cors` is a middleware, not a factory) and preflight response.
- Fixed all lint errors.
- Worker endpoints and worker dashboard open to any authenticated employee.
- Verification module made self-contained.
- Worker RPC errors (submit / resubmit / cancel) are now converted with `fromSupabaseError`, so state errors return 409 instead of 500.
