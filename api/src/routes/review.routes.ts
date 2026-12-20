import { Router, type Request } from 'express';
import { isValidObjectId } from 'mongoose';
import {
  ApiErrorCode,
  ApiPath,
  ApiPathParam,
  ApiQueryParam,
  UserRole,
  WeekStatus,
  returnWeekSchema,
  type ApiResponse,
  type ReturnWeekRequest,
  type ReviewWeekDetail,
  type ReviewWeekRow,
  type ReviewWeeksResponse,
} from '@repa/shared';
import { HttpError } from '../errors/http-error.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AttendanceWeekModel, type AttendanceWeekDoc } from '../models/attendance-week.model.js';
import { SeasonModel, toSeasonDto } from '../models/season.model.js';
import { UserModel } from '../models/user.model.js';
import {
  parseWeekNumber,
  seasonFromQuery,
  toWeekStudent,
  unlockedWeeks,
  weekDetail,
  weekSummary,
} from '../attendance/weeks.js';
import type { AttendanceRouterDeps } from './attendance.routes.js';

const STATUS_VALUES = new Set<string>(Object.values(WeekStatus));

/** Admins review students' weeks. */
export function createReviewRouter({ today }: AttendanceRouterDeps): Router {
  const router = Router();
  const adminOnly = [authenticate, requireRole(UserRole.Admin)];

  /**
   * GET /api/review/weeks[?seasonId&weekNumber&class&status]
   * Every student for one week (default: the current week), including those who haven't started.
   */
  router.get(ApiPath.ReviewWeeks, ...adminOnly, async (req, res) => {
    const season = await seasonFromQuery(req);
    const weekCount = unlockedWeeks(season, today());
    const requested = req.query[ApiQueryParam.WeekNumber];
    const weekNumber = requested === undefined ? (weekCount || null) : parseWeekNumber(requested);
    if (weekNumber !== null && weekNumber > weekCount) throw new HttpError(404, ApiErrorCode.NotFound, 'Week not found');

    let rows: ReviewWeekRow[] = [];
    if (weekNumber !== null) {
      const classFilter = Number(req.query[ApiQueryParam.Class]);
      const students = await UserModel.find({
        roles: UserRole.User,
        disabled: { $ne: true },
        ...(Number.isInteger(classFilter) && classFilter > 0 ? { class: classFilter } : {}),
      }).sort({ class: 1, lastName: 1, firstName: 1 });
      const docs = await AttendanceWeekModel.find({ seasonId: season._id, weekNumber, userId: { $in: students.map((s) => s._id) } });
      const byUser = new Map(docs.map((doc) => [doc.userId.toString(), doc]));

      rows = students.map((student) => {
        const doc = byUser.get(student.id as string);
        return {
          ...weekSummary(season, weekNumber, doc),
          id: doc ? (doc.id as string) : null,
          student: toWeekStudent(student),
          submittedAt: doc?.submittedAt ? doc.submittedAt.toISOString() : null,
        };
      });
      const status = req.query[ApiQueryParam.Status];
      if (typeof status === 'string' && STATUS_VALUES.has(status)) rows = rows.filter((row) => row.status === status);
    }

    const body: ApiResponse<ReviewWeeksResponse> = {
      data: { season: toSeasonDto(season), weekNumber, weekCount, rows },
    };
    res.json(body);
  });

  /** GET /api/review/weeks/:id — one student's week. */
  router.get(ApiPath.ReviewWeek, ...adminOnly, async (req, res) => {
    const body: ApiResponse<ReviewWeekDetail> = { data: await detail(await findWeekOr404(req), today()) };
    res.json(body);
  });

  /** POST /api/review/weeks/:id/approve — approve a submitted week, which locks it. */
  router.post(ApiPath.ReviewWeekApprove, ...adminOnly, async (req, res) => {
    const week = await findWeekOr404(req);
    const updated = await AttendanceWeekModel.findOneAndUpdate(
      { _id: week._id, status: WeekStatus.Submitted },
      { $set: { status: WeekStatus.Approved, review: reviewBy(req, null) } },
      { new: true },
    );
    if (!updated) throw new HttpError(409, ApiErrorCode.InvalidWeekStatus, 'Only submitted weeks can be approved');
    const body: ApiResponse<ReviewWeekDetail> = { data: await detail(updated, today()) };
    res.json(body);
  });

  /** POST /api/review/weeks/:id/return — send a submitted or approved week back to the student to fix. */
  router.post(ApiPath.ReviewWeekReturn, ...adminOnly, validateBody(returnWeekSchema), async (req, res) => {
    const week = await findWeekOr404(req);
    const { comment } = req.body as ReturnWeekRequest;
    const updated = await AttendanceWeekModel.findOneAndUpdate(
      { _id: week._id, status: { $in: [WeekStatus.Submitted, WeekStatus.Approved] } },
      { $set: { status: WeekStatus.Returned, review: reviewBy(req, comment) } },
      { new: true },
    );
    if (!updated) throw new HttpError(409, ApiErrorCode.InvalidWeekStatus, 'Only submitted or approved weeks can be sent back');
    const body: ApiResponse<ReviewWeekDetail> = { data: await detail(updated, today()) };
    res.json(body);
  });

  return router;
}

function reviewBy(req: Request, comment: string | null) {
  const admin = req.user!;
  return { comment, reviewedAt: new Date(), reviewerId: admin._id, reviewerName: `${admin.firstName} ${admin.lastName}` };
}

async function findWeekOr404(req: Request): Promise<AttendanceWeekDoc> {
  const id = req.params[ApiPathParam.Id];
  const week = typeof id === 'string' && isValidObjectId(id) ? await AttendanceWeekModel.findById(id) : null;
  if (!week) throw new HttpError(404, ApiErrorCode.NotFound, 'Week not found');
  return week;
}

async function detail(week: AttendanceWeekDoc, today: string): Promise<ReviewWeekDetail> {
  const [season, student] = await Promise.all([SeasonModel.findById(week.seasonId), UserModel.findById(week.userId)]);
  if (!season || !student) throw new HttpError(404, ApiErrorCode.NotFound, 'Week not found');
  const base = weekDetail(season, week.weekNumber, today, week);
  return { ...base, id: week.id as string, student: toWeekStudent(student), seasonName: season.name };
}
