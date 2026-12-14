
import { z } from 'zod';
import { BULK_HEAVY_BATCH_SIZE } from '../../lib/bulk';
import { ROLES, EMPLOYEE_STATUSES } from '../../types/env';
import { isValidDate, todayIST } from '../../lib/dates';
import { JOINING_AFTER_18_MESSAGE, joinsBefore18 } from '../../lib/joiningDate';

const aadhaarSchema = z.string()
  .transform((value) => value.replace(/ /g, ''))
  .refine((value) => /^\d{12}$/.test(value), {
    message: 'Enter a valid 12-digit Aadhaar number.',
  })
  .refine((value) => /^[2-9]/.test(value), {
    message: 'Aadhaar number must start with a digit from 2 to 9.',
  });

// The Employee ID (EMP-001) is made by the server. A value sent by the client is
// accepted but ignored, so old clients that still send it do not break.
const ignoredEmployeeCode = z.unknown().optional();

const emailSchema = z.string().trim().toLowerCase().email();

const nameSchema = z.string().trim().min(2).max(100);
const designationSchema = z.string().trim().min(2).max(60);

function isAdultDate(value: string): boolean {
  if (!isValidDate(value) || value >= todayIST()) {
    return false;
  }

  const today = todayIST();

  // Both dates use the YYYY-MM-DD format.
  // Explicit extraction avoids possibly undefined array elements.
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const day = Number(today.slice(8, 10));

  const birthYear = Number(value.slice(0, 4));
  const birthMonth = Number(value.slice(5, 7));
  const birthDay = Number(value.slice(8, 10));

  let age = year - birthYear;

  if (
    month < birthMonth ||
    (month === birthMonth && day < birthDay)
  ) {
    age -= 1;
  }

  return age >= 18;
}

const dateOfBirthSchema = z.string().refine(isAdultDate, {
  message: 'Employee must be at least 18 years old.',
});

const dateOfJoiningSchema = z.string().refine(
  (value) => isValidDate(value) && value <= todayIST(),
  { message: 'Date of joining cannot be in the future.' },
);

const passwordSchema = z.string()
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password must not exceed 72 characters.')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
  .regex(/[0-9]/, 'Password must contain at least one digit.');

export const employeeListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(EMPLOYEE_STATUSES).optional(),
  role: z.enum(ROLES).optional(),
  designation: z.string().trim().max(60).optional(),
  sort: z.enum([
    'default',
    'name:asc',
    'name:desc',
    'employeeCode:asc',
    'employeeCode:desc',
    'srNo:asc',
    'srNo:desc',
    'dateOfJoining:asc',
    'dateOfJoining:desc',
    'createdAt:asc',
    'createdAt:desc',
  ]).default('default'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
}).strict();

export const createEmployeeSchema = z.object({
  name: nameSchema,
  aadhaar: aadhaarSchema,
  employeeCode: ignoredEmployeeCode,
  email: emailSchema,
  designation: designationSchema,
  dateOfBirth: dateOfBirthSchema,
  dateOfJoining: dateOfJoiningSchema,
  initialPassword: passwordSchema,
  salaryVisible: z.boolean().default(false),
  canBeAssistant: z.boolean().default(true),
}).strict().superRefine((value, ctx) => {
  // Cross-field rule: the joining date cannot be before the 18th birthday.
  if (joinsBefore18(value.dateOfBirth, value.dateOfJoining)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['dateOfJoining'],
      message: JOINING_AFTER_18_MESSAGE,
    });
  }
}).transform(({ employeeCode: _ignored, ...rest }) => rest);

export const updateEmployeeSchema = z.object({
  name: nameSchema.optional(),
  designation: designationSchema.optional(),
  dateOfBirth: dateOfBirthSchema.optional(),
  dateOfJoining: dateOfJoiningSchema.optional(),
  employeeCode: ignoredEmployeeCode,
  email: emailSchema.optional(),
  salaryVisible: z.boolean().optional(),
  canBeAssistant: z.boolean().optional(),
  aadhaar: aadhaarSchema.optional(),
}).strict().superRefine((value, ctx) => {
  // Both dates sent: compare them here. When only one is sent, the service
  // compares it with the stored other one.
  if (
    value.dateOfBirth !== undefined &&
    value.dateOfJoining !== undefined &&
    joinsBefore18(value.dateOfBirth, value.dateOfJoining)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['dateOfJoining'],
      message: JOINING_AFTER_18_MESSAGE,
    });
  }
}).transform(({ employeeCode: _ignored, ...rest }) => rest).refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field is required.' },
);

export const employeeReasonSchema = z.object({
  reason: z.string().trim().min(5).max(300),
}).strict();

export const reactivateEmployeeSchema = z.object({
  reason: z.string().trim().min(5).max(300).optional(),
}).strict();

// Activate or deactivate many employees. A reason (5 to 300 characters) is
// required to deactivate, as for a single employee; it is optional to activate.
export const bulkEmployeeStatusSchema = z
  .object({
    ids: z
      .array(z.string().uuid())
      .min(1)
      .max(BULK_HEAVY_BATCH_SIZE)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: 'Employee IDs must be unique.',
      }),
    action: z.enum(['DEACTIVATE', 'REACTIVATE']),
    reason: z.string().trim().min(5).max(300).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.action === 'DEACTIVATE' && !value.reason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'A reason of 5 to 300 characters is required.',
      });
    }
  });

export const resetEmployeePasswordSchema = z.object({
  newPassword: passwordSchema,
}).strict();

export const employeeLookupQuerySchema = z.object({
  role: z.enum(ROLES).optional(),
  // 'true': only people who can be picked as an assistant.
  forAssistant: z.enum(['true', 'false']).optional(),
}).strict();

export const employeeIdParamSchema = z.string().uuid();

export type EmployeeListQuery = z.infer<typeof employeeListQuerySchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
export type EmployeeReasonInput = z.infer<typeof employeeReasonSchema>;
export type ReactivateEmployeeInput = z.infer<typeof reactivateEmployeeSchema>;
export type ResetEmployeePasswordInput = z.infer<typeof resetEmployeePasswordSchema>;
