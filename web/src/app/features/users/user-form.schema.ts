import { z } from 'zod';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  UserRole,
  classSchema,
  emailSchema,
  firstNameSchema,
  lastNameSchema,
  passwordSchema,
  rolesSchema,
} from '@repa/shared';

/** What the user form edits. `class` is null until a number is entered. */
export interface UserFormModel {
  email: string;
  firstName: string;
  lastName: string;
  class: number | null;
  password: string;
  roles: UserRole[];
}

export const emptyUserForm = (): UserFormModel => ({
  email: '',
  firstName: '',
  lastName: '',
  class: null,
  password: '',
  roles: [UserRole.User],
});

const common = {
  email: emailSchema,
  firstName: firstNameSchema,
  lastName: lastNameSchema,
  class: classSchema,
  roles: rolesSchema,
};

/** Creating: a password is required. Built from the same shared schemas the API validates with. */
export const createUserFormSchema = z.object({ ...common, password: passwordSchema });

/** Editing: an empty password means "keep the current one". */
export const editUserFormSchema = z.object({
  ...common,
  password: z
    .string()
    .refine(
      (value) => value.length === 0 || (value.length >= PASSWORD_MIN_LENGTH && value.length <= PASSWORD_MAX_LENGTH),
      `Password must be ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} characters, or empty to keep the current one`,
    ),
});
