import { WebRoute } from '@repa/shared';

/** Client-side route path segments (relative, as used in the router config). */
export enum AppRoute {
  Home = '',
  Login = 'login',
  ForgotPassword = 'forgot-password',
  ResetPassword = WebRoute.ResetPassword,
  Users = 'users',
  Attendance = 'attendance',
  Review = 'review',
  Seasons = 'seasons',
  New = 'new',
}

/** Names of `:param` route parameters. */
export enum RouteParam {
  Id = 'id',
  WeekNumber = 'weekNumber',
}

export enum AppQueryParam {
  /** Page to return to after signing in. */
  ReturnUrl = 'returnUrl',
  /** Set after a successful password reset, so the login page can confirm it. */
  PasswordReset = 'passwordReset',
}

/** Absolute URL from path segments, e.g. routeUrl(AppRoute.Users, id) -> /users/<id>. */
export const routeUrl = (...segments: string[]): string =>
  `/${segments.filter((segment) => segment !== AppRoute.Home).map(encodeURIComponent).join('/')}`;
