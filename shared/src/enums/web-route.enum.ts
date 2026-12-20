/**
 * Web app routes the API needs to know about (e.g. to build links in emails).
 * Relative paths, as used in the Angular router config.
 */
export enum WebRoute {
  ResetPassword = 'reset-password',
}

export enum WebQueryParam {
  /** Password reset token in the reset link. */
  Token = 'token',
}
