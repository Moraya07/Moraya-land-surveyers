import type { SupabaseClient } from '@supabase/supabase-js';

export type Role = 'MAIN_ADMIN' | 'SUB_ADMIN' | 'WORKER';

export type Permission =
  | 'employee_management'
  | 'site_management'
  | 'work_expense_view'
  | 'verification'
  | 'income_management'
  | 'salary_management'
  | 'billing_management'
  | 'report_view'
  | 'export'
  | 'audit_view';

/** Cloudflare Workers Rate Limiting binding (optional). */
export interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  SUPABASE_ANON_KEY: string;
  AADHAAR_ENC_KEY: string;
  AADHAAR_HASH_KEY: string;
  ALLOWED_ORIGINS: string;
  ENVIRONMENT: 'development' | 'test' | 'production';
  /** Per-IP limiter for sign-in and password-reset endpoints. */
  AUTH_IP_LIMITER?: RateLimitBinding;
  /** Per-account limiter (keyed by email) for the same endpoints. */
  AUTH_ACCOUNT_LIMITER?: RateLimitBinding;
  /** Per-IP limiter for the public website lead form (5 per minute). */
  LEAD_IP_LIMITER?: RateLimitBinding;
  /** Secret for hashing visitor IPs (HMAC-SHA-256). Without it ip_hash stays empty. */
  LEAD_HASH_SECRET?: string;
  /** Cloudflare Turnstile secret. When set, the lead form must send a valid turnstileToken. */
  TURNSTILE_SECRET_KEY?: string;
}

export interface AuthContext {
  userId: string;
  employeeId: string;
  employeeCode: string;
  name: string;
  email: string;
  role: Role;
  status: 'ACTIVE';
  permissions: Permission[];
  salaryVisible: boolean;
}

export type AppEnv = {
  Bindings: Env;
  Variables: {
    requestId: string;
    auth: AuthContext;
    db: SupabaseClient;
  };
};

export type EmployeeStatus = 'ACTIVE' | 'INACTIVE' | 'REVOKED';
export type SiteStatus = 'ACTIVE' | 'COMPLETED' | 'INACTIVE';

export type VerificationStatus =
  | 'DRAFT'
  | 'PENDING_VERIFICATION'
  | 'VERIFIED'
  | 'CHANGES_REQUESTED'
  | 'REJECTED'
  | 'CANCELLED';

export type IncomeStatus =
  | 'PENDING'
  | 'RECEIVED'
  | 'PARTIALLY_RECEIVED'
  | 'CANCELLED';

export type SalaryStatus =
  | 'PENDING'
  | 'PAID'
  | 'PARTIALLY_PAID'
  | 'CANCELLED';

export type InvoiceStatus =
  | 'DRAFT'
  | 'ISSUED'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'CANCELLED';

export type ExpenseCategory = 'TRAVEL' | 'FOOD' | 'TRANSPORT' | 'OTHER';

export type PaymentMode =
  | 'CASH'
  | 'BANK_TRANSFER'
  | 'UPI'
  | 'CHEQUE'
  | 'OTHER';

export type Period =
  | 'today'
  | 'this-week'
  | 'this-month'
  | 'previous-month'
  | 'this-fy'
  | 'all'
  | 'custom';

export const ROLES = [
  'MAIN_ADMIN',
  'SUB_ADMIN',
  'WORKER',
] as const;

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

export const EMPLOYEE_STATUSES = [
  'ACTIVE',
  'INACTIVE',
  'REVOKED',
] as const;

export const SITE_STATUSES = [
  'ACTIVE',
  'COMPLETED',
  'INACTIVE',
] as const;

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

export const EXPENSE_CATEGORIES = [
  'TRAVEL',
  'FOOD',
  'TRANSPORT',
  'OTHER',
] as const;

export const PAYMENT_MODES = [
  'CASH',
  'BANK_TRANSFER',
  'UPI',
  'CHEQUE',
  'OTHER',
] as const;

export const PERIODS = [
  'today',
  'this-week',
  'this-month',
  'previous-month',
  'this-fy',
  'all',
  'custom',
] as const;