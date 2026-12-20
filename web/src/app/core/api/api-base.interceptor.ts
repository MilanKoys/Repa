import { PlatformLocation } from '@angular/common';
import { inject } from '@angular/core';
import type { HttpInterceptorFn } from '@angular/common/http';
import { API_PREFIX } from '@repa/shared';

/**
 * Sends API requests under the app's base path, so the app also works when served
 * from a sub-path (e.g. <base href="/v2/"> calls /v2/api/...). At "/" nothing changes.
 * Runs after the auth interceptor, which still sees the plain /api/... paths.
 */
export const apiBaseInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API_PREFIX)) return next(req);
  const base = (inject(PlatformLocation).getBaseHrefFromDOM() ?? '/').replace(/\/+$/, '');
  return next(base ? req.clone({ url: `${base}${req.url}` }) : req);
};
