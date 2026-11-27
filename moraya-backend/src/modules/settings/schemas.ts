import { z } from 'zod';

const companyNameSchema = z
  .string()
  .trim()
  .min(2)
  .max(100);

const mobileSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/^\+91/, ''))
  .refine((value) => /^\d{10}$/.test(value), {
    message: 'Mobile number must contain exactly 10 digits.',
  });

const panSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/)
  .transform((value) => value.toUpperCase());

const gstinSchema = z
  .string()
  .trim()
  .regex(
    /^(?:[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][1-9A-Za-z]Z[0-9A-Za-z])?$/,
    'Invalid GSTIN.',
  )
  .transform((value) =>
    value === '' ? null : value.toUpperCase(),
  );

export const companySettingsSchema = z
  .object({
    name: companyNameSchema.default('MORAYA LAND SURVEYORS'),
    servicesLine: z.string().trim().max(200).default(''),
    address: z.string().trim().max(300).default(''),
    mobiles: z.array(mobileSchema).min(1).max(4),
    pan: panSchema,
    email: z.string().trim().email(),
    gstin: gstinSchema.nullable(),
  })
  .strict();

const ifscSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/)
  .transform((value) => value.toUpperCase());

export const bankSettingsSchema = z
  .object({
    accountHolder: z.string().trim().min(2).max(100),
    bankName: z.string().trim().min(2).max(100),
    accountNumber: z
      .string()
      .trim()
      .regex(/^\d{9,18}$/),
    ifsc: ifscSchema,
    branch: z.string().trim().max(100).default(''),
    upiId: z.string().trim().max(60).nullable(),
  })
  .strict();

export const invoiceSettingsSchema = z
  .object({
    prefix: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{2,6}$/)
      .transform((value) => value.toUpperCase())
      .default('MS'),
    contactNote: z.string().trim().max(300).default(''),
    signatoryLabel: z.string().trim().max(80).default(''),
  })
  .strict();

export const settingsSectionSchema = z.enum([
  'company',
  'bank',
  'invoice',
]);

export type CompanySettings = z.infer<
  typeof companySettingsSchema
>;

export type BankSettings = z.infer<
  typeof bankSettingsSchema
>;

export type InvoiceSettings = z.infer<
  typeof invoiceSettingsSchema
>;

export type SettingsSection = z.infer<
  typeof settingsSectionSchema
>;