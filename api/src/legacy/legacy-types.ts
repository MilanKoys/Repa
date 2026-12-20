/**
 * Shapes of the old Repa database, as found in a mongodump of it.
 * Every field is optional or loosely typed: old records are inconsistent.
 */

/** `status` of an old attendance day. */
export enum LegacyStatus {
  Draft = 1,
  Submitted = 2,
  Returned = 3,
  Approved = 4,
}

/** Value of the old `role` field for administrators (students have `user` or none). */
export const LEGACY_ADMIN_ROLE = 'admin';

export interface LegacyUser {
  /** The old app's own id; attendances point at it through `user`. */
  id?: string;
  username?: string;
  email?: string;
  role?: string;
  firstname?: string | null;
  surname?: string | null;
  /** e.g. "3.V.", "4.V.2026", "Old", "PDM", or missing. */
  class?: string | null;
  /** Set when the old app soft-deleted the account. */
  deleted?: { by?: string; stamp?: Date } | null;
  created?: Date | null;
}

/** One line of an old attendance day. */
export interface LegacyEntry {
  /** Subject abbreviation, often empty. */
  class?: string | null;
  description?: string | null;
  /** Hours ("2", "6,5", "2h"), a clock range ("8:00-9:35"), or junk. */
  time?: string | null;
}

/** One school day of one student. `place` is ignored by the import. */
export interface LegacyAttendance {
  /** LegacyUser.id of the owner; sometimes a number or null in old data. */
  user?: unknown;
  /** Local midnight of the day, stored as a UTC instant. */
  date?: Date | null;
  content?: LegacyEntry[] | null;
  status?: number | null;
}
