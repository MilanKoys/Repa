/** Lifecycle of a student's attendance week. */
export enum WeekStatus {
  /** No entries saved yet. Never stored: shown for students who haven't started a week. */
  NotStarted = 'not_started',
  /** Saved by the student, not submitted. Editable. */
  Draft = 'draft',
  /** Waiting for an admin. Read-only for the student. */
  Submitted = 'submitted',
  /** Approved by an admin. Locked until an admin sends it back. */
  Approved = 'approved',
  /** Sent back by an admin with a comment. Editable, must be resubmitted. */
  Returned = 'returned',
}

/** Statuses in which the student may edit the week's entries. */
export const EDITABLE_WEEK_STATUSES: readonly WeekStatus[] = [WeekStatus.NotStarted, WeekStatus.Draft, WeekStatus.Returned];
