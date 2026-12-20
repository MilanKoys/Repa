import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import type { UserRole } from '@repa/shared';
import { AppQueryParam, AppRoute, routeUrl } from '../app-route';
import { AuthService } from './auth.service';

/** Only signed-in users; others go to the login page and come back afterwards. */
export const authGuard: CanActivateFn = (_route, state) => {
  if (inject(AuthService).isAuthenticated()) return true;
  return inject(Router).createUrlTree([routeUrl(AppRoute.Login)], {
    queryParams: { [AppQueryParam.ReturnUrl]: state.url },
  });
};

/** Only signed-out users (e.g. the login page); signed-in users go home. */
export const guestGuard: CanActivateFn = () => {
  if (!inject(AuthService).isAuthenticated()) return true;
  return inject(Router).createUrlTree([routeUrl(AppRoute.Home)]);
};

/** Only users with at least one of the roles; others go home. Use after authGuard. */
export function roleGuard(...roles: UserRole[]): CanActivateFn {
  return () => {
    const userRoles = inject(AuthService).user()?.roles ?? [];
    if (roles.some((role) => userRoles.includes(role))) return true;
    return inject(Router).createUrlTree([routeUrl(AppRoute.Home)]);
  };
}

/** Accepts only same-origin, app-relative paths, so ?returnUrl cannot redirect off-site. */
export function safeReturnUrl(value: string | null | undefined): string {
  const fallback = routeUrl(AppRoute.Home);
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  return value;
}
