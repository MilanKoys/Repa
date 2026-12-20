import type { WeekStatus } from '../enums/week-status.enum.js';

export interface Season {
  id: string;
  name: string;
  /** Monday of week 1 (YYYY-MM-DD). */
  startDate: string;
  endDate: string | null;
  active: boolean;
  createdAt: string;
}

export interface AttendanceEntry {
  id: string;
  subject: string;
  description: string;
  minutes: number;
}

export interface WeekReview {
  comment: string | null;
  /** ISO timestamp. */
  reviewedAt: string;
  reviewerName: string;
}

/** One week of a season as listed for a student. */
export interface WeekSummary {
  seasonId: string;
  weekNumber: number;
  /** Monday (YYYY-MM-DD). */
  startDate: string;
  /** Friday (YYYY-MM-DD). */
  endDate: string;
  status: WeekStatus;
  entryCount: number;
  totalMinutes: number;
}

/** A week with its entries. */
export interface AttendanceWeek extends WeekSummary {
  /** Null until the student saves something. */
  id: string | null;
  entries: AttendanceEntry[];
  submittedAt: string | null;
  /** The latest admin decision, if any. */
  review: WeekReview | null;
  /** Whether the student may still change entries (active season, editable status). */
  editable: boolean;
}

export interface WeekStudent {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  class: number;
}

/** A row of the admin review list: one student for one week. */
export interface ReviewWeekRow extends WeekSummary {
  /** Null when the student hasn't started the week. */
  id: string | null;
  student: WeekStudent;
  submittedAt: string | null;
}

/** A student's week as opened by an admin. */
export interface ReviewWeekDetail extends AttendanceWeek {
  id: string;
  student: WeekStudent;
  seasonName: string;
}

/** Response of GET /api/attendance/weeks: a student's unlocked weeks, newest first. */
export interface StudentWeeksResponse {
  season: Season;
  weeks: WeekSummary[];
}

/** Response of GET /api/review/weeks. */
export interface ReviewWeeksResponse {
  season: Season;
  /** The week shown; null when no week of the season is unlocked yet. */
  weekNumber: number | null;
  /** Weeks unlocked so far (1..weekCount can be reviewed). */
  weekCount: number;
  rows: ReviewWeekRow[];
}
