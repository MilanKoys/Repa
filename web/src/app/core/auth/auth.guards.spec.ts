import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, type ActivatedRouteSnapshot, type RouterStateSnapshot, type UrlTree } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { UserRole } from '@repa/shared';
import { TEST_ADMIN, storeSession } from '../../../testing/auth-fixtures';
import { AppRoute, routeUrl } from '../app-route';
import { authGuard, guestGuard, roleGuard, safeReturnUrl } from './auth.guards';

const PROTECTED_URL = '/reports?week=3';

describe('auth guards', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  function run(guard: typeof authGuard, url = PROTECTED_URL) {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient()] });
    return TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    );
  }

  it('authGuard redirects signed-out users to login, remembering where they were going', () => {
    const result = run(authGuard) as UrlTree;
    const serializer = TestBed.inject(Router);
    expect(serializer.serializeUrl(result)).toBe(
      `${routeUrl(AppRoute.Login)}?returnUrl=${encodeURIComponent(PROTECTED_URL)}`,
    );
  });

  it('authGuard lets signed-in users through', () => {
    storeSession();
    expect(run(authGuard)).toBe(true);
  });

  it('guestGuard sends signed-in users home', () => {
    storeSession();
    const result = run(guestGuard) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(result)).toBe(routeUrl(AppRoute.Home));
  });

  it('guestGuard lets signed-out users through', () => {
    expect(run(guestGuard)).toBe(true);
  });

  it('roleGuard lets users with the role through', () => {
    storeSession({ user: TEST_ADMIN });
    expect(run(roleGuard(UserRole.Admin))).toBe(true);
  });

  it('roleGuard sends users without the role home', () => {
    storeSession();
    const result = run(roleGuard(UserRole.Admin)) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(result)).toBe(routeUrl(AppRoute.Home));
  });
});

describe('safeReturnUrl', () => {
  it.each([
    ['/reports?week=3', '/reports?week=3'],
    [null, '/'],
    ['', '/'],
    ['https://evil.example', '/'],
    ['//evil.example', '/'],
    ['/\\evil.example', '/'],
    ['javascript:alert(1)', '/'],
  ])('%s -> %s', (input, expected) => {
    expect(safeReturnUrl(input)).toBe(expected);
  });
});
