export enum ApiErrorCode {
  ValidationError = 'VALIDATION_ERROR',
  Unauthorized = 'UNAUTHORIZED',
  InvalidCredentials = 'INVALID_CREDENTIALS',
  Forbidden = 'FORBIDDEN',
  NotFound = 'NOT_FOUND',
  Conflict = 'CONFLICT',
  CannotDeleteSelf = 'CANNOT_DELETE_SELF',
  CannotRemoveOwnAdminRole = 'CANNOT_REMOVE_OWN_ADMIN_ROLE',
  InvalidResetToken = 'INVALID_RESET_TOKEN',
  InternalError = 'INTERNAL_ERROR',
}
