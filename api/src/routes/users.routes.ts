import { Router, type Request } from 'express';
import { isValidObjectId, mongo } from 'mongoose';
import {
  ApiErrorCode,
  ApiPath,
  ApiPathParam,
  UserRole,
  createUserSchema,
  updateUserSchema,
  type ApiResponse,
  type CreateUserInput,
  type UpdateUserInput,
  type User,
} from '@repa/shared';
import { hashPassword } from '../auth/password.js';
import { HttpError } from '../errors/http-error.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AttendanceWeekModel } from '../models/attendance-week.model.js';
import { PasswordResetTokenModel } from '../models/password-reset-token.model.js';
import { UserModel, toUserDto, type UserDoc } from '../models/user.model.js';

const DUPLICATE_KEY = 11000;

export const usersRouter = Router();

// Every route in this router is admin only.
const adminOnly = [authenticate, requireRole(UserRole.Admin)];

/** GET /api/users — all users, sorted by class, then last and first name. */
usersRouter.get(ApiPath.Users, ...adminOnly, async (_req, res) => {
  const users = await UserModel.find().sort({ class: 1, lastName: 1, firstName: 1 });
  const body: ApiResponse<User[]> = { data: users.map(toUserDto) };
  res.json(body);
});

/** GET /api/users/:id */
usersRouter.get(ApiPath.UserById, ...adminOnly, async (req, res) => {
  const user = await findUserOr404(req);
  const body: ApiResponse<User> = { data: toUserDto(user) };
  res.json(body);
});

/** POST /api/users — create a user. */
usersRouter.post(ApiPath.Users, ...adminOnly, validateBody(createUserSchema), async (req, res) => {
  const { password, ...input } = req.body as CreateUserInput;
  try {
    const user = await UserModel.create({ ...input, passwordHash: await hashPassword(password) });
    const body: ApiResponse<User> = { data: toUserDto(user) };
    res.status(201).location(`${ApiPath.Users}/${user.id}`).json(body);
  } catch (err) {
    throw mapDuplicateEmail(err);
  }
});

/** PATCH /api/users/:id — update any subset of fields. A password replaces the current one. */
usersRouter.patch(ApiPath.UserById, ...adminOnly, validateBody(updateUserSchema), async (req, res) => {
  const user = await findUserOr404(req);
  const { password, ...changes } = req.body as UpdateUserInput;

  if (user.id === req.user!.id && changes.roles && !changes.roles.includes(UserRole.Admin)) {
    throw new HttpError(403, ApiErrorCode.CannotRemoveOwnAdminRole, 'You cannot remove your own admin role');
  }
  if (user.id === req.user!.id && changes.disabled) {
    throw new HttpError(403, ApiErrorCode.CannotDisableSelf, 'You cannot disable your own account');
  }

  user.set(changes);
  if (password) {
    user.set({ passwordHash: await hashPassword(password), passwordChangedAt: new Date() });
  }
  try {
    await user.save();
  } catch (err) {
    throw mapDuplicateEmail(err);
  }
  if (password) await PasswordResetTokenModel.deleteMany({ userId: user._id });

  const body: ApiResponse<User> = { data: toUserDto(user) };
  res.json(body);
});

/** DELETE /api/users/:id */
usersRouter.delete(ApiPath.UserById, ...adminOnly, async (req, res) => {
  const user = await findUserOr404(req);
  if (user.id === req.user!.id) {
    throw new HttpError(403, ApiErrorCode.CannotDeleteSelf, 'You cannot delete your own account');
  }
  await Promise.all([
    user.deleteOne(),
    PasswordResetTokenModel.deleteMany({ userId: user._id }),
    AttendanceWeekModel.deleteMany({ userId: user._id }),
  ]);
  res.status(204).end();
});

async function findUserOr404(req: Request): Promise<UserDoc> {
  const id = req.params[ApiPathParam.Id];
  const user = typeof id === 'string' && isValidObjectId(id) ? await UserModel.findById(id) : null;
  if (!user) throw new HttpError(404, ApiErrorCode.NotFound, 'User not found');
  return user;
}

function mapDuplicateEmail(err: unknown): unknown {
  if (err instanceof mongo.MongoServerError && err.code === DUPLICATE_KEY) {
    return new HttpError(409, ApiErrorCode.Conflict, 'A user with this email already exists', [
      { path: 'email', message: 'Email is already taken' },
    ]);
  }
  return err;
}
