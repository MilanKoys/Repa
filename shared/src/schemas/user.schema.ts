import { z } from 'zod';
import { UserRole } from '../enums/user-role.enum.js';
import { emailSchema, passwordSchema } from './common.schema.js';

export const CLASS_MIN = 1;
export const CLASS_MAX = 1000;
export const NAME_MAX_LENGTH = 100;

export const userRoleSchema = z.enum(UserRole);

/** The class (student group) a user belongs to. */
export const classSchema = z
  .number({ error: 'Class is required' })
  .int('Class must be a whole number')
  .min(CLASS_MIN, `Class must be at least ${CLASS_MIN}`)
  .max(CLASS_MAX, `Class must be at most ${CLASS_MAX}`);

export const firstNameSchema = z.string().trim().min(1, 'First name is required').max(NAME_MAX_LENGTH);
export const lastNameSchema = z.string().trim().min(1, 'Last name is required').max(NAME_MAX_LENGTH);

export const rolesSchema = z
  .array(userRoleSchema)
  .min(1, 'At least one role is required')
  .transform((roles) => [...new Set(roles)]);

/** Body of POST /api/users. Usable on the frontend for form validation too. */
export const createUserSchema = z.strictObject({
  email: emailSchema,
  /** Initial password, set by the admin creating the user. */
  password: passwordSchema,
  firstName: firstNameSchema,
  lastName: lastNameSchema,
  class: classSchema,
  roles: rolesSchema.default([UserRole.User]),
});

/** Body of PATCH /api/users/:id. Every field optional; a password replaces the current one. */
export const updateUserSchema = z
  .strictObject({
    email: emailSchema,
    password: passwordSchema,
    firstName: firstNameSchema,
    lastName: lastNameSchema,
    class: classSchema,
    roles: rolesSchema,
    disabled: z.boolean(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update');

/** What the client sends (roles optional). */
export type CreateUserRequest = z.input<typeof createUserSchema>;
/** What the server works with after parsing (normalized email, deduplicated roles). */
export type CreateUserInput = z.output<typeof createUserSchema>;

export type UpdateUserRequest = z.input<typeof updateUserSchema>;
export type UpdateUserInput = z.output<typeof updateUserSchema>;
