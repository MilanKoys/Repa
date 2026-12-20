import type { RequestHandler } from 'express';
import { isValidObjectId } from 'mongoose';
import { ApiErrorCode, TokenType, type UserRole } from '@repa/shared';
import { issuedBeforePasswordChange, verifyAccessToken } from '../auth/tokens.js';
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

const BEARER_PREFIX = `${TokenType.Bearer} `;

/**
 * Requires a valid `Authorization: Bearer <jwt>` header and loads the user.
 * Roles are read from the database, not the token, so role changes apply immediately.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith(BEARER_PREFIX) ? header.slice(BEARER_PREFIX.length) : undefined;
  if (!token) return next(new HttpError(401, ApiErrorCode.Unauthorized, 'Missing bearer token'));

  let userId: string | undefined;
  let issuedAt: number | undefined;
  try {
    ({ userId, issuedAt } = verifyAccessToken(token));
  } catch {
    return next(new HttpError(401, ApiErrorCode.Unauthorized, 'Invalid or expired token'));
  }
  if (!userId || !isValidObjectId(userId)) {
    return next(new HttpError(401, ApiErrorCode.Unauthorized, 'Invalid token subject'));
  }

  const user = await UserModel.findById(userId);
  if (!user) return next(new HttpError(401, ApiErrorCode.Unauthorized, 'User no longer exists'));
  if (user.disabled) return next(new HttpError(401, ApiErrorCode.Unauthorized, 'This account is disabled'));
  if (issuedBeforePasswordChange(issuedAt, user.passwordChangedAt)) {
    return next(new HttpError(401, ApiErrorCode.Unauthorized, 'Session ended because the password changed'));
  }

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
