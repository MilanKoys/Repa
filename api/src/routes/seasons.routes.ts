import { Router, type Request } from 'express';
import { isValidObjectId } from 'mongoose';
import {
  ApiErrorCode,
  ApiPath,
  ApiPathParam,
  UserRole,
  createSeasonSchema,
  mondayOf,
  updateSeasonSchema,
  type ApiResponse,
  type CreateSeasonInput,
  type Season,
  type UpdateSeasonInput,
} from '@repa/shared';
import { HttpError } from '../errors/http-error.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AttendanceWeekModel } from '../models/attendance-week.model.js';
import { SeasonModel, toSeasonDto, type SeasonDoc } from '../models/season.model.js';
import { activeSeasonOr404 } from '../attendance/weeks.js';

export const seasonsRouter = Router();

const adminOnly = [authenticate, requireRole(UserRole.Admin)];

/** GET /api/seasons — every season, newest first. Admin only. */
seasonsRouter.get(ApiPath.Seasons, ...adminOnly, async (_req, res) => {
  const seasons = await SeasonModel.find().sort({ startDate: -1 });
  const body: ApiResponse<Season[]> = { data: seasons.map(toSeasonDto) };
  res.json(body);
});

/** GET /api/seasons/active — the active season. Any signed-in user. */
seasonsRouter.get(ApiPath.SeasonActive, authenticate, async (_req, res) => {
  const body: ApiResponse<Season> = { data: toSeasonDto(await activeSeasonOr404()) };
  res.json(body);
});

/**
 * POST /api/seasons — create a season. It starts on the Monday of the given date's week.
 * The first season (or one created with active: true) becomes the active season.
 */
seasonsRouter.post(ApiPath.Seasons, ...adminOnly, validateBody(createSeasonSchema), async (req, res) => {
  const { active, startDate, endDate, name } = req.body as CreateSeasonInput;
  const makeActive = active || !(await SeasonModel.exists({ active: true }));
  if (makeActive) await SeasonModel.updateMany({ active: true }, { active: false });

  const season = await SeasonModel.create({ name, startDate: mondayOf(startDate), endDate: endDate ?? null, active: makeActive });
  const body: ApiResponse<Season> = { data: toSeasonDto(season) };
  res.status(201).location(`${ApiPath.Seasons}/${season.id}`).json(body);
});

/** PATCH /api/seasons/:id — rename or change dates. The start can't move once weeks exist. */
seasonsRouter.patch(ApiPath.SeasonById, ...adminOnly, validateBody(updateSeasonSchema), async (req, res) => {
  const season = await findSeasonOr404(req);
  const changes = req.body as UpdateSeasonInput;
  const startDate = changes.startDate === undefined ? season.startDate : mondayOf(changes.startDate);
  const endDate = changes.endDate === undefined ? season.endDate : changes.endDate;

  if (startDate !== season.startDate && (await AttendanceWeekModel.exists({ seasonId: season._id }))) {
    throw new HttpError(409, ApiErrorCode.SeasonInUse, 'The start date cannot change after students have recorded attendance');
  }
  if (endDate && endDate < startDate) {
    throw new HttpError(400, ApiErrorCode.ValidationError, 'Invalid request body', [
      { path: 'endDate', message: 'End date must be on or after the start date' },
    ]);
  }

  season.set({ ...(changes.name === undefined ? {} : { name: changes.name }), startDate, endDate: endDate ?? null });
  await season.save();
  const body: ApiResponse<Season> = { data: toSeasonDto(season) };
  res.json(body);
});

/** POST /api/seasons/:id/activate — make this the active season (the previous one is deactivated). */
seasonsRouter.post(ApiPath.SeasonActivate, ...adminOnly, async (req, res) => {
  const season = await findSeasonOr404(req);
  if (!season.active) {
    await SeasonModel.updateMany({ active: true }, { active: false });
    season.active = true;
    await season.save();
  }
  const body: ApiResponse<Season> = { data: toSeasonDto(season) };
  res.json(body);
});

/** DELETE /api/seasons/:id — only inactive seasons without any attendance. */
seasonsRouter.delete(ApiPath.SeasonById, ...adminOnly, async (req, res) => {
  const season = await findSeasonOr404(req);
  if (season.active) {
    throw new HttpError(409, ApiErrorCode.SeasonInUse, 'Activate another season before deleting this one');
  }
  if (await AttendanceWeekModel.exists({ seasonId: season._id })) {
    throw new HttpError(409, ApiErrorCode.SeasonInUse, 'This season has recorded attendance and cannot be deleted');
  }
  await season.deleteOne();
  res.status(204).end();
});

async function findSeasonOr404(req: Request): Promise<SeasonDoc> {
  const id = req.params[ApiPathParam.Id];
  const season = typeof id === 'string' && isValidObjectId(id) ? await SeasonModel.findById(id) : null;
  if (!season) throw new HttpError(404, ApiErrorCode.NotFound, 'Season not found');
  return season;
}
