export const VERIFICATION_STATUSES = [
  'DRAFT',
  'PENDING_VERIFICATION',
  'VERIFIED',
  'CHANGES_REQUESTED',
  'REJECTED',
  'CANCELLED',
] as const;

export const INCOME_STATUSES = [
  'PENDING',
  'RECEIVED',
  'PARTIALLY_RECEIVED',
  'CANCELLED',
] as const;

export const SALARY_STATUSES = [
  'PENDING',
  'PAID',
  'PARTIALLY_PAID',
  'CANCELLED',
] as const;

export const INVOICE_STATUSES = [
  'DRAFT',
  'ISSUED',
  'PARTIALLY_PAID',
  'PAID',
  'CANCELLED',
] as const;

export const SITE_STATUSES = ['ACTIVE', 'COMPLETED', 'INACTIVE'] as const;
export const EMPLOYEE_STATUSES = ['ACTIVE', 'INACTIVE', 'REVOKED'] as const;
export const EXPENSE_CATEGORIES = ['TRAVEL', 'FOOD', 'TRANSPORT', 'OTHER'] as const;
export const PAYMENT_MODES = ['CASH', 'BANK_TRANSFER', 'UPI', 'CHEQUE', 'OTHER'] as const;

export const PERMISSIONS = [
  'employee_management',
  'site_management',
  'work_expense_view',
  'verification',
  'income_management',
  'salary_management',
  'billing_management',
  'report_view',
  'export',
  'audit_view',
] as const;

export const ROLES = ['MAIN_ADMIN', 'SUB_ADMIN', 'WORKER'] as const;

export type VerificationStatusValue = (typeof VERIFICATION_STATUSES)[number];
export type IncomeStatusValue = (typeof INCOME_STATUSES)[number];
export type SalaryStatusValue = (typeof SALARY_STATUSES)[number];
export type InvoiceStatusValue = (typeof INVOICE_STATUSES)[number];
export type SiteStatusValue = (typeof SITE_STATUSES)[number];
export type EmployeeStatusValue = (typeof EMPLOYEE_STATUSES)[number];
export type ExpenseCategoryValue = (typeof EXPENSE_CATEGORIES)[number];
export type PaymentModeValue = (typeof PAYMENT_MODES)[number];
export type PermissionValue = (typeof PERMISSIONS)[number];
export type RoleValue = (typeof ROLES)[number];
