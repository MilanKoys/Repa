import { z } from 'zod';
import { emailSchema, PASSWORD_MAX_LENGTH } from './common.schema.js';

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
