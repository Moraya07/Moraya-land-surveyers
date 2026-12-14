// src/api/types.ts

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

export type SiteStatus = 'ACTIVE' | 'COMPLETED' | 'INACTIVE';
export type EmployeeStatus = 'ACTIVE' | 'INACTIVE' | 'REVOKED';
export type ExpenseCategory = 'TRAVEL' | 'FOOD' | 'TRANSPORT' | 'OTHER';
export type PaymentMode = 'CASH' | 'BANK_TRANSFER' | 'UPI' | 'CHEQUE' | 'OTHER';

export interface ListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  totals?: Record<string, number>;
  totalsApproximate?: boolean;
}

export interface Me {
  employeeId: string;
  employeeCode: string;
  name: string;
  email: string;
  designation: string;
  role: Role;
  status: EmployeeStatus;
  permissions: Permission[];
  salaryVisible: boolean;
  preferences: {
    language: 'en' | 'mr';
    theme: 'light' | 'dark';
  };
  /** Changes whenever the profile photo changes; null when there is none. */
  photoUpdatedAt: string | null;
}

export interface EmployeeDto {
  id: string;
  srNo: number;
  employeeCode: string;
  name: string;
  aadhaarMasked: string;
  email: string;
  designation: string;
  dateOfBirth: string;
  dateOfJoining: string;
  role: Role;
  status: EmployeeStatus;
  salaryVisible: boolean;
  canBeAssistant: boolean;
  photoUpdatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeDetail extends EmployeeDto {
  statusReason: string | null;
  permissions: Permission[];
  createdBy: { id: string; name: string } | null;
}

export interface UserDto {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  designation: string;
  role: Role;
  status: EmployeeStatus;
  permissions: Permission[];
  photoUpdatedAt?: string | null;
}

export interface UserDetail extends Omit<UserDto, 'permissions'> {
  permissions: {
    permission: Permission;
    grantedAt: string;
    grantedBy: { id: string; name: string } | null;
  }[];
}

export interface SiteDto {
  id: string;
  srNo: number;
  siteDate: string;
  location: string;
  name: string;
  clientName: string;
  status: SiteStatus;
  defaultRatePaise: number | null;
  statusReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SiteSummary {
  siteId: string;
  verified: {
    incomePaise: number | null;
    expensePaise: number | null;
    netBalancePaise: number | null;
  };
  pending: {
    expensePaise: number | null;
    workEntries: number | null;
    incomePaise: number | null;
  };
  counts: {
    verifiedWorkEntries: number | null;
    visits: number | null;
    invoices: number | null;
  };
  lastWorkDate: string | null;
}

export interface WorkEntryListItem {
  id: string;
  entryNo: string;
  workDate: string;
  workTime: string;
  status: VerificationStatus;
  site: { id: string; name: string; clientName: string };
  surveyor: { id: string; name: string; employeeCode: string };
  assistant: { id: string; name: string; employeeCode: string } | null;
  expense: {
    id: string;
    expenseNo: string;
    amountPaise: number;
    /** Primary (first) category, kept for older data. */
    category: ExpenseCategory;
    /** All selected categories. */
    categories: ExpenseCategory[];
    status: VerificationStatus;
  } | null;
  remarks: string | null;
  version: number;
  reviewReason: string | null;
  submittedAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
  /** Set when an admin edited the entry in Approvals (last edit). */
  editedBy?: { id: string; name: string } | null;
  editedAt?: string | null;
}

export interface WorkEntryDetail extends WorkEntryListItem {
  verifiedBy: { id: string; name: string } | null;
  versions: {
    version: number;
    action: string;
    actorName: string | null;
    reason: string | null;
    snapshot: object;
    createdAt: string;
  }[];
}

export interface ExpenseListItem {
  id: string;
  expenseNo: string;
  workEntryId: string;
  workEntryNo: string;
  expenseDate: string;
  amountPaise: number;
  /** Primary (first) category, kept for older data. */
  category: ExpenseCategory;
  /** All selected categories. */
  categories: ExpenseCategory[];
  remarks: string | null;
  status: VerificationStatus;
  voidReason: string | null;
  employee: { id: string; name: string; employeeCode: string };
  site: { id: string; name: string };
  verifiedAt: string | null;
  createdAt: string;
}

export interface ExpenseDetail extends ExpenseListItem {
  workEntry: {
    id: string;
    entryNo: string;
    workDate: string;
    status: VerificationStatus;
  };
  history: AuditItem[];
}

export interface IncomeListItem {
  id: string;
  incomeNo: string;
  siteId: string;
  siteName: string;
  clientName: string;
  incomeDate: string;
  amountPaise: number;
  receivedPaise: number;
  reference: string | null;
  remarks: string | null;
  status: IncomeStatus;
  invoiceId: string | null;
  invoiceNo: string | null;
  /** Set when this income is the visit rate of a work entry. */
  workEntryId?: string | null;
  cancelReason: string | null;
  createdAt: string;
}

export interface SalaryDto {
  id: string;
  employee: {
    id: string;
    name: string;
    employeeCode: string;
    designation: string;
  };
  periodMonth: string;
  amountPaise: number;
  paidAmountPaise: number;
  pendingPaise: number;
  creditedDate: string | null;
  status: SalaryStatus;
  remarks: string | null;
  cancelReason: string | null;
  createdAt: string;
}

export interface AdvanceDto {
  id: string;
  employee: SalaryDto['employee'];
  date: string;
  amountPaise: number;
  note: string | null;
  createdAt: string;
}

export interface MonthlyTotalDto {
  employee: SalaryDto['employee'];
  month: string;
  salaryTotalPaise: number;
  advanceTotalPaise: number;
  /** Salary total - advance total. Calculated by the server; can be negative. */
  payingBalancePaise: number;
}

export interface MonthlyGrandTotals {
  salaryTotalPaise: number;
  advanceTotalPaise: number;
  payingBalancePaise: number;
}

export interface SalaryFigures {
  totalPaise: number;
  paidPaise: number;
  pendingPaise: number;
}

/** Salary page cards: all months (overall) and one month (month, YYYY-MM). */
export interface SalarySummary {
  overall: SalaryFigures;
  month: SalaryFigures & { month: string };
}

export interface InvoiceItem {
  lineNo: number;
  description: string;
  quantity: number;
  unit: string;
  ratePaise: number;
  amountPaise: number;
}

export interface InvoiceListItem {
  id: string;
  invoiceNo: string | null;
  fy: string | null;
  clientName: string;
  site: { id: string; name: string; location: string };
  invoiceDate: string;
  periodFrom: string | null;
  periodTo: string | null;
  status: InvoiceStatus;
  totalPaise: number;
  paidPaise: number;
  outstandingPaise: number;
  amountInWords: string;
  remarks: string | null;
  cancelReason: string | null;
  issuedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceDto extends InvoiceListItem {
  items: InvoiceItem[];
  visitDates: string[];
}

export interface SiteVisit {
  date: string;
  /** Employee work entries recorded for the site on this day. */
  entries: number;
  verifiedEntries: number;
}

export interface VisitSuggestion {
  siteId: string;
  from: string | null;
  to: string | null;
  /** Visit days to pre-load: every visit not already on a live invoice. */
  visitDates: string[];
  quantity: number;
  suggestedRatePaise: number | null;
  visits: SiteVisit[];
  /** Work entries behind the pre-loaded visit days. */
  entryCount: number;
  /** Visit days skipped because another live invoice already bills them. */
  alreadyBilledDates: string[];
}

export interface PaymentDto {
  id: string;
  paymentDate: string;
  amountPaise: number;
  mode: PaymentMode;
  reference: string | null;
  status: 'ACTIVE' | 'CANCELLED';
  incomeId: string;
  incomeNo: string | null;
  cancelReason: string | null;
  createdAt: string;
}

export interface Company {
  name: string;
  servicesLine: string;
  address: string;
  mobiles: string[];
  pan: string;
  email: string;
  gstin: string | null;
}

export interface Bank {
  accountHolder: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  branch: string;
  upiId: string | null;
}

export interface InvoiceSettings {
  prefix: string;
  contactNote: string;
  signatoryLabel: string;
}

/** Signature image info. The image itself: GET /signature (needs the access token). */
export interface SignatureInfo {
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  updatedAt: string;
}

export interface InvoicePrint {
  company: Company;
  bank: Bank;
  invoice: InvoiceDto;
  billTo: string;
  siteLine: string;
  invoiceNoDisplay: string;
  contactNote: string;
  signatoryLabel: string;
  signature?: SignatureInfo | null;
}

export interface AuditItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  actor: { id: string; name: string } | null;
  oldValue: unknown;
  newValue: unknown;
  reason: string | null;
  createdAt: string;
}

export interface AdminDashboard {
  period: { key?: string; from: string; to: string; label: string };
  counts: {
    activeEmployees: number;
    activeSites: number;
    pendingVerification: number;
  };
  money: {
    siteIncomePaise: number | null;
    siteExpensePaise: number | null;
    netBalancePaise: number | null;
    salaryPendingPaise: number | null;
  };
  recent: {
    work: WorkEntryListItem[];
    expenses: ExpenseListItem[];
    income: IncomeListItem[];
    pendingVerification: (WorkEntryListItem & { canVerify: boolean })[];
  };
  pendingSalaries: {
    id: string;
    employeeName: string;
    periodMonth: string;
    pendingPaise: number;
  }[];
  employeeActivity: {
    employeeId: string;
    name: string;
    verifiedWorkEntries: number;
    pendingWorkEntries: number;
  }[];
  activeSites: {
    id: string;
    name: string;
    clientName: string;
    verifiedWorkEntries: number;
  }[];
}

export interface WorkerDashboard {
  employee: { name: string; employeeCode: string };
  counts: {
    myWork: number;
    pending: number;
    changesRequested: number;
    verified: number;
    rejected: number;
  };
  expense: {
    totalPaise: number;
    verifiedPaise: number;
    pendingPaise: number;
  };
  recent: WorkEntryListItem[];
  changesRequested: WorkEntryListItem[];
  salary: {
    periodMonth: string;
    amountPaise: number;
    status: SalaryStatus;
  } | null;
}

export interface WorkerSite {
  id: string;
  name: string;
  location: string;
  clientName: string;
  status: SiteStatus;
  lastWorkDate: string | null;
  myVerifiedWorkCount: number;
}

export interface ReportColumn {
  key: string;
  label: string;
  align: 'left' | 'right' | 'center';
  type: 'text' | 'date' | 'money' | 'number' | 'status';
}

export interface ReportResult {
  reportKey: string;
  title: string;
  generatedAt: string;
  official: boolean;
  period: { from: string; to: string; label: string };
  filters: Record<string, string | null>;
  subject: {
    employeeName?: string;
    employeeCode?: string;
    designation?: string;
    siteName?: string;
    siteLocation?: string;
    clientName?: string;
  } | null;
  columns: ReportColumn[];
  rows: Record<string, string | number | null>[];
  totals: Record<string, number>;
  pending: Record<string, number> | null;
  notes: string[];
  /** Letterhead details, sent by the report API. */
  company?: Company;
  /** Bank details block under the table (same fields as the invoice). */
  bank?: Bank;
  /** Saved signature info; the image comes from GET /signature. */
  signature?: SignatureInfo | null;
  /** Note line in the footer (the invoice contact note from Settings). */
  contactNote?: string;
}

export interface FixedSalaryDto {
  employee: { id: string; name: string; employeeCode: string; designation: string };
  monthlySalaryPaise: number;
}

export interface FixedSalaryResult {
  monthlySalaryPaise: number;
  thisMonth: 'applied' | 'kept' | 'removed' | 'none';
}
