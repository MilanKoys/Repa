import { Router } from 'express';
import { mongo } from 'mongoose';
import {
  ApiErrorCode,
  ApiPath,
  UserRole,
  createUserSchema,
  type ApiResponse,
  type CreateUserInput,
  type User,
} from '@repa/shared';
import { hashPassword } from '../auth/password.js';
import { HttpError } from '../errors/http-error.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { UserModel, toUserDto } from '../models/user.model.js';

export const usersRouter = Router();

/** POST /api/users — create a user. Admin only. */
usersRouter.post(
  ApiPath.Users,
  authenticate,
  requireRole(UserRole.Admin),
  validateBody(createUserSchema),
  async (req, res) => {
    const { password, ...input } = req.body as CreateUserInput;
    try {
      const user = await UserModel.create({ ...input, passwordHash: await hashPassword(password) });
      const body: ApiResponse<User> = { data: toUserDto(user) };
      res.status(201).location(`${ApiPath.Users}/${user.id}`).json(body);
    } catch (err) {
      if (err instanceof mongo.MongoServerError && err.code === 11000) {
        throw new HttpError(409, ApiErrorCode.Conflict, 'A user with this email already exists', [
          { path: 'email', message: 'Email is already taken' },
        ]);
      }
      throw err;
    }
  },
);
