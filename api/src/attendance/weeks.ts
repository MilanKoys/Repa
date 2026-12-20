import type { Request } from 'express';
import { isValidObjectId } from 'mongoose';
import {
  ApiErrorCode,
  ApiPathParam,
  ApiQueryParam,
  EDITABLE_WEEK_STATUSES,
  WeekStatus,
  addDays,
  unlockedWeekCount,
  weekStart,
  type AttendanceWeek,
  type WeekStudent,
  type WeekSummary,
} from '@repa/shared';
import { HttpError } from '../errors/http-error.js';
import type { AttendanceWeekDoc } from '../models/attendance-week.model.js';
import { SeasonModel, type SeasonDoc } from '../models/season.model.js';
import type { UserDoc } from '../models/user.model.js';

/** Friday is 4 days after Monday. */
const FRIDAY_OFFSET = 4;

export async function activeSeasonOr404(): Promise<SeasonDoc> {
  const season = await SeasonModel.findOne({ active: true });
  if (!season) throw new HttpError(404, ApiErrorCode.NoActiveSeason, 'No season is active');
  return season;
}

/** The season from ?seasonId=, or the active one. */
export async function seasonFromQuery(req: Request): Promise<SeasonDoc> {
  const seasonId = req.query[ApiQueryParam.SeasonId];
  if (seasonId === undefined) return activeSeasonOr404();
  const season = typeof seasonId === 'string' && isValidObjectId(seasonId) ? await SeasonModel.findById(seasonId) : null;
  if (!season) throw new HttpError(404, ApiErrorCode.NotFound, 'Season not found');
  return season;
}

/** Parses a positive integer week number (path or query); throws 404 otherwise. */
export function parseWeekNumber(raw: unknown): number {
  const weekNumber = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(weekNumber) || weekNumber < 1) {
    throw new HttpError(404, ApiErrorCode.NotFound, 'Week not found');
  }
  return weekNumber;
}

export const weekNumberParam = (req: Request) => parseWeekNumber(req.params[ApiPathParam.WeekNumber]);

export function unlockedWeeks(season: SeasonDoc, today: string): number {
  return unlockedWeekCount(season.startDate, today, season.endDate);
}

export function isUnlocked(season: SeasonDoc, weekNumber: number, today: string): boolean {
  return weekNumber <= unlockedWeeks(season, today);
}

export function statusOf(doc: AttendanceWeekDoc | null | undefined): WeekStatus {
  return (doc?.status as WeekStatus | undefined) ?? WeekStatus.NotStarted;
}

export function isEditable(season: SeasonDoc, weekNumber: number, today: string, doc?: AttendanceWeekDoc | null) {
  return season.active && isUnlocked(season, weekNumber, today) && EDITABLE_WEEK_STATUSES.includes(statusOf(doc));
}

export function weekSummary(season: SeasonDoc, weekNumber: number, doc?: AttendanceWeekDoc | null): WeekSummary {
  const start = weekStart(season.startDate, weekNumber);
  const entries = doc?.entries ?? [];
  return {
    seasonId: season.id as string,
    weekNumber,
    startDate: start,
    endDate: addDays(start, FRIDAY_OFFSET),
    status: statusOf(doc),
    entryCount: entries.length,
    totalMinutes: entries.reduce((sum, entry) => sum + entry.minutes, 0),
  };
}

export function weekDetail(
  season: SeasonDoc,
  weekNumber: number,
  today: string,
  doc?: AttendanceWeekDoc | null,
): AttendanceWeek {
  // Entries keep the order the student wrote them in.
  const entries = doc?.entries ?? [];
  return {
    ...weekSummary(season, weekNumber, doc),
    id: doc ? (doc.id as string) : null,
    entries: entries.map((entry) => ({
      id: entry._id.toString(),
      subject: entry.subject,
      description: entry.description,
      minutes: entry.minutes,
    })),
    submittedAt: doc?.submittedAt ? doc.submittedAt.toISOString() : null,
    review: doc?.review
      ? {
          comment: doc.review.comment ?? null,
          reviewedAt: doc.review.reviewedAt.toISOString(),
          reviewerName: doc.review.reviewerName,
        }
      : null,
    editable: isEditable(season, weekNumber, today, doc),
  };
}

export function toWeekStudent(user: UserDoc): WeekStudent {
  return {
    id: user.id as string,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    class: user.class,
  };
}
