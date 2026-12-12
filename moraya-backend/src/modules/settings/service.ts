import type { SupabaseClient } from '@supabase/supabase-js';

import { writeAudit } from '../../lib/audit';
import type { AuthContext } from '../../types/env';

import {
  bankSettingsSchema,
  companySettingsSchema,
  invoiceSettingsSchema,
  type BankSettings,
  type CompanySettings,
  type InvoiceSettings,
  type SettingsSection,
} from './schemas';

import {
  getSettingsRows,
  upsertSetting,
} from './repo';

import { signatureInfoFromValue, type SignatureInfo } from './signature';

const DEFAULT_COMPANY: CompanySettings = {
  name: 'MORAYA LAND SURVEYORS',
  servicesLine: '',
  address: '',
  mobiles: [],
  pan: '',
  email: '',
  gstin: null,
};

const DEFAULT_BANK: BankSettings = {
  accountHolder: '',
  bankName: '',
  accountNumber: '',
  ifsc: '',
  branch: '',
  upiId: null,
};

const DEFAULT_INVOICE: InvoiceSettings = {
  prefix: 'MS',
  contactNote: '',
  signatoryLabel: '',
};

export interface SettingsResponse {
  company: CompanySettings;
  bank: BankSettings;
  invoice: InvoiceSettings;
  /** Signature image info (the file itself: GET /api/signature). null = none uploaded. */
  signature: SignatureInfo | null;
}

function parseStoredValue<T>(
  schema: {
    safeParse: (value: unknown) =>
      | { success: true; data: T }
      | { success: false };
  },
  value: unknown,
  fallback: T,
): T {
  const result = schema.safeParse(value);

  return result.success ? result.data : fallback;
}

function maskAccountNumber(value: unknown): unknown {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value)
  ) {
    return value;
  }

  const result: Record<string, unknown> = {
    ...value,
  };

  const accountNumber = result.accountNumber;

  if (
    typeof accountNumber === 'string' &&
    accountNumber.length >= 4
  ) {
    result.accountNumber = `XXXX${accountNumber.slice(-4)}`;
  } else if (typeof accountNumber === 'string') {
    result.accountNumber = 'XXXX';
  }

  return result;
}

function getSectionValue(
  rows: Map<string, unknown>,
  key: SettingsSection,
): unknown {
  return rows.get(key);
}

export async function getSettings(
  db: SupabaseClient,
): Promise<SettingsResponse> {
  const rows = await getSettingsRows(db);

  const values = new Map<string, unknown>();

  for (const row of rows) {
    values.set(row.key, row.value);
  }

  return {
    company: parseStoredValue(
      companySettingsSchema,
      getSectionValue(values, 'company'),
      DEFAULT_COMPANY,
    ),
    bank: parseStoredValue(
      bankSettingsSchema,
      getSectionValue(values, 'bank'),
      DEFAULT_BANK,
    ),
    invoice: parseStoredValue(
      invoiceSettingsSchema,
      getSectionValue(values, 'invoice'),
      DEFAULT_INVOICE,
    ),
    signature: signatureInfoFromValue(
      getSectionValue(values, 'signature' as SettingsSection),
    ),
  };
}

async function updateSection<T>(
  db: SupabaseClient,
  auth: AuthContext,
  key: SettingsSection,
  value: T,
): Promise<T> {
  const rows = await getSettingsRows(db);
  const previousRow = rows.find((row) => row.key === key);

  const oldValue = previousRow?.value ?? null;

  const saved = await upsertSetting(
    db,
    key,
    value,
    auth.employeeId,
  );

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'SETTINGS_UPDATED',
    entityType: 'SETTINGS',
    entityId: key,
    summary: `${auth.name} updated ${key} settings`,
    oldValue:
      key === 'bank'
        ? maskAccountNumber(oldValue)
        : oldValue,
    newValue:
      key === 'bank'
        ? maskAccountNumber(saved.value)
        : saved.value,
  });

  return value;
}

export async function updateCompanySettings(
  db: SupabaseClient,
  auth: AuthContext,
  value: CompanySettings,
): Promise<CompanySettings> {
  return updateSection(
    db,
    auth,
    'company',
    value,
  );
}

export async function updateBankSettings(
  db: SupabaseClient,
  auth: AuthContext,
  value: BankSettings,
): Promise<BankSettings> {
  return updateSection(
    db,
    auth,
    'bank',
    value,
  );
}

export async function updateInvoiceSettings(
  db: SupabaseClient,
  auth: AuthContext,
  value: InvoiceSettings,
): Promise<InvoiceSettings> {
  return updateSection(
    db,
    auth,
    'invoice',
    value,
  );
}