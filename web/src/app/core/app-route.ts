/** Client-side route paths (relative, as used in the router config). */
export enum AppRoute {
  Home = '',
  Login = 'login',
}

/** Query parameter carrying the page to return to after signing in. */
export enum AppQueryParam {
  ReturnUrl = 'returnUrl',
}

/** Absolute URL for a route, for router.navigate / navigateByUrl. */
export const routeUrl = (route: AppRoute): string => `/${route}`;
