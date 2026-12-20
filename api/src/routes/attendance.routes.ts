import { Router } from 'express';
import {
  ApiErrorCode,
  ApiPath,
  EDITABLE_WEEK_STATUSES,
  UserRole,
  WeekStatus,
  saveWeekEntriesSchema,
  type ApiResponse,
  type AttendanceWeek,
  type SaveWeekEntriesInput,
  type StudentWeeksResponse,
} from '@repa/shared';
import { HttpError } from '../errors/http-error.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AttendanceWeekModel } from '../models/attendance-week.model.js';
import { toSeasonDto } from '../models/season.model.js';
import {
  activeSeasonOr404,
  isUnlocked,
  seasonFromQuery,
  statusOf,
  unlockedWeeks,
  weekDetail,
  weekNumberParam,
  weekSummary,
} from '../attendance/weeks.js';

export interface AttendanceRouterDeps {
  /** Today's date (YYYY-MM-DD) in the app's time zone. */
  today: () => string;
}

/** A student's own attendance. Requires the `user` role. */
export function createAttendanceRouter({ today }: AttendanceRouterDeps): Router {
  const router = Router();
  const studentOnly = [authenticate, requireRole(UserRole.User)];

  /** GET /api/attendance/weeks[?seasonId] — the unlocked weeks of the (active) season, newest first. */
  router.get(ApiPath.AttendanceWeeks, ...studentOnly, async (req, res) => {
    const season = await seasonFromQuery(req);
    const count = unlockedWeeks(season, today());
    const docs = await AttendanceWeekModel.find({ seasonId: season._id, userId: req.user!._id });
    const byWeek = new Map(docs.map((doc) => [doc.weekNumber, doc]));

    const weeks = Array.from({ length: count }, (_, i) => count - i).map((n) => weekSummary(season, n, byWeek.get(n)));
    const body: ApiResponse<StudentWeeksResponse> = { data: { season: toSeasonDto(season), weeks } };
    res.json(body);
  });

  /** GET /api/attendance/weeks/:weekNumber[?seasonId] — one week with its entries. */
  router.get(ApiPath.AttendanceWeek, ...studentOnly, async (req, res) => {
    const season = await seasonFromQuery(req);
    const weekNumber = weekNumberParam(req);
    if (!isUnlocked(season, weekNumber, today())) throw new HttpError(404, ApiErrorCode.NotFound, 'Week not found');

    const doc = await AttendanceWeekModel.findOne({ seasonId: season._id, userId: req.user!._id, weekNumber });
    const body: ApiResponse<AttendanceWeek> = { data: weekDetail(season, weekNumber, today(), doc) };
    res.json(body);
  });

  /** PUT /api/attendance/weeks/:weekNumber/entries — replace the week's entries (active season only). */
  router.put(ApiPath.AttendanceWeekEntries, ...studentOnly, validateBody(saveWeekEntriesSchema), async (req, res) => {
    const season = await activeSeasonOr404();
    const weekNumber = weekNumberParam(req);
    if (!isUnlocked(season, weekNumber, today())) {
      throw new HttpError(409, ApiErrorCode.WeekNotUnlocked, 'This week has not started yet');
    }

    const { entries } = req.body as SaveWeekEntriesInput;

    const filter = { seasonId: season._id, userId: req.user!._id, weekNumber };
    const existing = await AttendanceWeekModel.findOne(filter);
    if (!EDITABLE_WEEK_STATUSES.includes(statusOf(existing))) {
      throw new HttpError(409, ApiErrorCode.WeekLocked, 'This week is submitted or approved and cannot be changed');
    }

    // Only update while still editable, so a concurrent submit/approve can't be overwritten.
    const doc = await AttendanceWeekModel.findOneAndUpdate(
      { ...filter, status: { $in: [WeekStatus.Draft, WeekStatus.Returned] } },
      { $set: { entries } },
      { new: true },
    ) ?? (existing ? null : await AttendanceWeekModel.create({ ...filter, entries, status: WeekStatus.Draft }));
    if (!doc) throw new HttpError(409, ApiErrorCode.WeekLocked, 'This week is submitted or approved and cannot be changed');

    const body: ApiResponse<AttendanceWeek> = { data: weekDetail(season, weekNumber, today(), doc) };
    res.json(body);
  });

  /** POST /api/attendance/weeks/:weekNumber/submit — send the week for review. */
  router.post(ApiPath.AttendanceWeekSubmit, ...studentOnly, async (req, res) => {
    const season = await activeSeasonOr404();
    const weekNumber = weekNumberParam(req);
    if (!isUnlocked(season, weekNumber, today())) {
      throw new HttpError(409, ApiErrorCode.WeekNotUnlocked, 'This week has not started yet');
    }

    const filter = { seasonId: season._id, userId: req.user!._id, weekNumber };
    const existing = await AttendanceWeekModel.findOne(filter);
    if (!existing?.entries.length) {
      throw new HttpError(400, ApiErrorCode.ValidationError, 'Add at least one entry before submitting', [
        { path: 'entries', message: 'Add at least one entry before submitting' },
      ]);
    }

    const doc = await AttendanceWeekModel.findOneAndUpdate(
      { ...filter, status: { $in: [WeekStatus.Draft, WeekStatus.Returned] } },
      { $set: { status: WeekStatus.Submitted, submittedAt: new Date() } },
      { new: true },
    );
    if (!doc) throw new HttpError(409, ApiErrorCode.InvalidWeekStatus, 'This week has already been submitted');

    const body: ApiResponse<AttendanceWeek> = { data: weekDetail(season, weekNumber, today(), doc) };
    res.json(body);
  });

  return router;
}
