import { HttpErrorResponse, HttpStatusCode, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { API_PREFIX, ApiPath, TokenType } from '@repa/shared';
import { AuthService } from './auth.service';

/**
 * Adds the bearer token to API requests, and signs the user out when the API
 * rejects the token (except on the login request itself, where 401 means bad credentials).
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API_PREFIX)) return next(req);

  const auth = inject(AuthService);
  const token = auth.accessToken();
  const request = token ? req.clone({ setHeaders: { Authorization: `${TokenType.Bearer} ${token}` } }) : req;

  return next(request).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === HttpStatusCode.Unauthorized &&
        req.url !== ApiPath.AuthLogin &&
        auth.isAuthenticated()
      ) {
        auth.logout();
      }
      return throwError(() => error);
    }),
  );
};
