import { z } from 'zod';
import { emailSchema, passwordSchema, PASSWORD_MAX_LENGTH } from './common.schema.js';

/**
 * Body of POST /api/auth/login.
 * The password is only checked for presence, not against the creation rules,
 * so changing those rules later never locks existing users out.
 */
export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(PASSWORD_MAX_LENGTH),
});

export type LoginRequest = z.input<typeof loginSchema>;

/** Body of POST /api/auth/forgot-password. */
export const forgotPasswordSchema = z.strictObject({
  email: emailSchema,
});

export type ForgotPasswordRequest = z.input<typeof forgotPasswordSchema>;

/** Body of POST /api/auth/reset-password. */
export const resetPasswordSchema = z.strictObject({
  token: z.string().min(1, 'Reset token is missing').max(256),
  password: passwordSchema,
});

export type ResetPasswordRequest = z.input<typeof resetPasswordSchema>;
