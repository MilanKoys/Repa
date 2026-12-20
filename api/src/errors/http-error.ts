import type { ApiErrorCode, ValidationIssue } from '@repa/shared';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly details?: ValidationIssue[],
  ) {
    super(message);
    this.name = 'HttpError';
  }
}
