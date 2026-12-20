import type { ErrorRequestHandler, RequestHandler } from 'express';
import { Error as MongooseError } from 'mongoose';
import { ApiErrorCode, type ApiErrorResponse } from '@repa/shared';
import { HttpError } from '../errors/http-error.js';

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new HttpError(404, ApiErrorCode.NotFound, 'Route not found'));
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let httpError: HttpError;

  if (err instanceof HttpError) {
    httpError = err;
  } else if (err instanceof MongooseError.ValidationError) {
    // Stored data failed the model's rules, e.g. a user saved before a field became required.
    const details = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message }));
    httpError = new HttpError(400, ApiErrorCode.ValidationError, 'Invalid data', details);
  } else if (err instanceof SyntaxError && 'body' in err) {
    httpError = new HttpError(400, ApiErrorCode.ValidationError, 'Malformed JSON body');
  } else {
    console.error(err);
    httpError = new HttpError(500, ApiErrorCode.InternalError, 'Internal server error');
  }

  const body: ApiErrorResponse = {
    error: {
      code: httpError.code,
      message: httpError.message,
      ...(httpError.details ? { details: httpError.details } : {}),
    },
  };
  res.status(httpError.status).json(body);
};
