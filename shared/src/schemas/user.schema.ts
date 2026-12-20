import { z } from 'zod';
import { UserRole } from '../enums/user-role.enum.js';

export const userRoleSchema = z.enum(UserRole);

/** Body of POST /api/users. Usable on the frontend for form validation too. */
export const createUserSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email('Invalid email address').max(254)),
  firstName: z.string().trim().min(1, 'First name is required').max(100),
  lastName: z.string().trim().min(1, 'Last name is required').max(100),
  roles: z
    .array(userRoleSchema)
    .min(1, 'At least one role is required')
    .transform((roles) => [...new Set(roles)])
    .default([UserRole.User]),
});

/** What the client sends (roles optional). */
export type CreateUserRequest = z.input<typeof createUserSchema>;
/** What the server works with after parsing (normalized email, deduplicated roles). */
export type CreateUserInput = z.output<typeof createUserSchema>;
