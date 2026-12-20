import type { RequestHandler } from 'express';
import { ApiErrorCode } from '@repa/shared';
import type { z } from 'zod';
import { HttpError } from '../errors/http-error.js';

/** Validates and replaces req.body with the parsed (normalized) result. */
export function validateBody(schema: z.ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new HttpError(400, ApiErrorCode.ValidationError, 'Invalid request body', details));
    }
    req.body = result.data;
    next();
  };
}
