import type { UserRole } from '../enums/user-role.enum.js';

/** A user as returned by the API (JSON wire format). */
export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: UserRole[];
  /** ISO-8601 timestamp. */
  createdAt: string;
}
