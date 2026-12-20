import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { isValidObjectId } from 'mongoose';
import { ApiErrorCode, type UserRole } from '@repa/shared';
import { env } from '../config/env.js';
import { HttpError } from '../errors/http-error.js';
import { UserModel, type UserDoc } from '../models/user.model.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by `authenticate`. */
      user?: UserDoc;
    }
  }
}

export function signAccessToken(userId: string): string {
  return jwt.sign({}, env.JWT_SECRET, {
    subject: userId,
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] & string,
  });
}

/**
 * Requires a valid `Authorization: Bearer <jwt>` header and loads the user.
 * Roles are read from the database, not the token, so role changes apply immediately.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  if (!token) return next(new HttpError(401, ApiErrorCode.Unauthorized, 'Missing bearer token'));

  let userId: string | undefined;
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    userId = typeof payload === 'object' ? payload.sub : undefined;
  } catch {
    return next(new HttpError(401, ApiErrorCode.Unauthorized, 'Invalid or expired token'));
  }
  if (!userId || !isValidObjectId(userId)) {
    return next(new HttpError(401, ApiErrorCode.Unauthorized, 'Invalid token subject'));
  }

  const user = await UserModel.findById(userId);
  if (!user) return next(new HttpError(401, ApiErrorCode.Unauthorized, 'User no longer exists'));

  req.user = user;
  next();
};

/** Must run after `authenticate`. Passes if the user has at least one of the roles. */
export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    const userRoles = req.user?.roles ?? [];
    if (!roles.some((role) => userRoles.includes(role))) {
      return next(new HttpError(403, ApiErrorCode.Forbidden, 'Insufficient permissions'));
    }
    next();
  };
}
