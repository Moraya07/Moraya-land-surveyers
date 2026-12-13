
import { z } from 'zod';
import { dateSchema } from '../../lib/dates';

export const AUDIT_ENTITY_TYPES = [
  'EMPLOYEE',
  'USER',
  'SITE',
  'WORK_ENTRY',
  'EXPENSE',
  'INCOME',
  'SALARY',
  'ADVANCE',
  'INVOICE',
  'INVOICE_PAYMENT',
  'SETTINGS',
  'AUTH',
] as const;

export const AUDIT_ACTIONS = [
  'EMPLOYEE_CREATED',
  'EMPLOYEE_UPDATED',
  'EMPLOYEE_DEACTIVATED',
  'EMPLOYEE_REACTIVATED',
  'EMPLOYEE_REVOKED',
  'PASSWORD_RESET',
  'PASSWORD_CHANGED',
  'PHOTO_UPDATED',
  'PHOTO_REMOVED',
  'AADHAAR_VIEWED',
  'SUBADMIN_PROMOTED',
  'SUBADMIN_REVOKED',
  'PERMISSIONS_CHANGED',
  'SITE_CREATED',
  'SITE_UPDATED',
  'SITE_STATUS_CHANGED',
  'WORK_CREATED',
  'WORK_UPDATED',
  'WORK_EDITED_BY_ADMIN',
  'WORK_SUBMITTED',
  'WORK_APPROVED',
  'WORK_CHANGES_REQUESTED',
  'WORK_REJECTED',
  'WORK_CANCELLED',
  'EXPENSE_VOIDED',
  'INCOME_CREATED',
  'INCOME_UPDATED',
  'INCOME_CANCELLED',
  'SALARY_CREATED',
  'SALARY_UPDATED',
  'SALARY_CANCELLED',
  'SALARY_FIXED_UPDATED',
  'ADVANCE_CREATED',
  'ADVANCE_UPDATED',
  'ADVANCE_DELETED',
  'INVOICE_CREATED',
  'INVOICE_UPDATED',
  'INVOICE_ISSUED',
  'INVOICE_CANCELLED',
  'PAYMENT_RECORDED',
  'PAYMENT_CANCELLED',
  'SETTINGS_UPDATED',
] as const;

export const auditListQuerySchema = z
  .object({
    entityType: z.enum(AUDIT_ENTITY_TYPES).optional(),
    entityId: z.string().trim().max(100).optional(),
    action: z.enum(AUDIT_ACTIONS).optional(),
    actorId: z.string().uuid().optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    q: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(25),
  })
  .strict()
  .refine(
    (value) =>
      value.from === undefined ||
      value.to === undefined ||
      value.from <= value.to,
    {
      message: 'The from date must be on or before the to date.',
      path: ['to'],
    },
  );

export const auditIdParamSchema = z.string().uuid();

export type AuditEntityType =
  (typeof AUDIT_ENTITY_TYPES)[number];

export type AuditAction =
  (typeof AUDIT_ACTIONS)[number];

export type AuditListQuery = z.infer<
  typeof auditListQuerySchema
>;
