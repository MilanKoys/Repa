import { HttpErrorResponse } from '@angular/common/http';
import { ApiErrorCode, type ApiErrorResponse } from '@repa/shared';

const MESSAGES: Partial<Record<ApiErrorCode, string>> = {
  [ApiErrorCode.InvalidCredentials]: 'Incorrect email or password.',
  [ApiErrorCode.Unauthorized]: 'Your session has expired. Please sign in again.',
  [ApiErrorCode.Forbidden]: 'You do not have permission to do that.',
  [ApiErrorCode.NotFound]: 'It looks like this no longer exists.',
  [ApiErrorCode.Conflict]: 'A user with this email already exists.',
  [ApiErrorCode.CannotDeleteSelf]: 'You cannot delete your own account.',
  [ApiErrorCode.CannotRemoveOwnAdminRole]: 'You cannot remove your own admin role.',
  [ApiErrorCode.InvalidResetToken]: 'This reset link is invalid or has expired. Request a new one.',
  [ApiErrorCode.NoActiveSeason]: 'No season is active yet. An admin needs to start one.',
  [ApiErrorCode.WeekLocked]: 'This week has been submitted or approved and can no longer be changed.',
  [ApiErrorCode.WeekNotUnlocked]: 'This week has not started yet.',
  [ApiErrorCode.InvalidWeekStatus]: 'This week changed in the meantime. Reload to see its current status.',
  [ApiErrorCode.SeasonInUse]: 'This season is in use and cannot be changed that way.',
};

/** HttpClient reports network failures (server down, CORS, offline) as status 0. */
const NETWORK_FAILURE_STATUS = 0;

const NETWORK_ERROR = 'Cannot reach the server. Check your connection and try again.';
const GENERIC_ERROR = 'Something went wrong. Please try again.';

/** The API error code of a failed request, if the response used the standard error envelope. */
export function apiErrorCode(error: unknown): ApiErrorCode | undefined {
  if (!(error instanceof HttpErrorResponse)) return undefined;
  return (error.error as Partial<ApiErrorResponse> | null)?.error?.code;
}

/** A message suitable for showing to the user. */
export function apiErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse && error.status === NETWORK_FAILURE_STATUS) return NETWORK_ERROR;
  const code = apiErrorCode(error);
  return (code && MESSAGES[code]) ?? GENERIC_ERROR;
}
