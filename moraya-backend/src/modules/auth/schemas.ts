import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(128),
}).strict();

export const refreshSchema = z.object({
  refreshToken: z.string().min(1),
}).strict();

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
}).strict();

export const updatePreferencesSchema = z.object({
  language: z.enum(['en', 'mr']).optional(),
  theme: z.enum(['light', 'dark']).optional(),
}).strict().refine(
  (value) => value.language !== undefined || value.theme !== undefined,
  { message: 'At least one preference is required.' },
);

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string()
    .min(8, 'Password must be at least 8 characters.')
    .max(72, 'Password must not exceed 72 characters.')
    .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
    .regex(/[0-9]/, 'Password must contain at least one digit.'),
}).strict().superRefine((value, ctx) => {
  if (value.currentPassword === value.newPassword) {
    ctx.addIssue({
      code: 'custom',
      path: ['newPassword'],
      message: 'New password must be different from the current password.',
    });
  }
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;