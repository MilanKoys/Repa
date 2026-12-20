import type { UserRole } from '../enums/user-role.enum.js';

/** A user as returned by the API (JSON wire format). */
export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  /** The class (student group) the user belongs to. */
  class: number;
  roles: UserRole[];
  /** ISO-8601 timestamp. */
  createdAt: string;
}
