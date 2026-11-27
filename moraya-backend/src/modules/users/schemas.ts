
import { z } from 'zod';
import { ROLES, EMPLOYEE_STATUSES, PERMISSIONS } from '../../types/env';

const permissionSchema = z.enum(PERMISSIONS);

const reasonSchema = z.string().trim().min(5).max(300);

export const userListQuerySchema = z.object({
  role: z.enum(ROLES).optional(),
  status: z.enum(EMPLOYEE_STATUSES).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
}).strict();

export const promoteUserSchema = z.object({
  permissions: z.array(permissionSchema).min(1),
  reason: reasonSchema.optional(),
}).strict().refine(
  (value) => new Set(value.permissions).size === value.permissions.length,
  { message: 'Permissions must be unique.', path: ['permissions'] },
);

export const revokeSubAdminSchema = z.object({
  reason: reasonSchema,
}).strict();

export const updateUserPermissionsSchema = z.object({
  permissions: z.array(permissionSchema).min(1),
  reason: reasonSchema,
}).strict().refine(
  (value) => new Set(value.permissions).size === value.permissions.length,
  { message: 'Permissions must be unique.', path: ['permissions'] },
);

export const userIdParamSchema = z.string().uuid();

export type UserListQuery = z.infer<typeof userListQuerySchema>;
export type PromoteUserInput = z.infer<typeof promoteUserSchema>;
export type RevokeSubAdminInput = z.infer<typeof revokeSubAdminSchema>;
export type UpdateUserPermissionsInput = z.infer<typeof updateUserPermissionsSchema>;
