import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiPath, UserRole } from '@repa/shared';
import { ONE_HOUR_S, TEST_TOKEN, TEST_USER, loginResponse, storeSession } from '../../../testing/auth-fixtures';
import { routeUrl, AppRoute } from '../app-route';
import { authInterceptor } from './auth.interceptor';
import { AuthService, AuthStorageKey } from './auth.service';

describe('AuthService', () => {
  let http: HttpTestingController;

  function setup(): AuthService {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(AuthService);
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('starts signed out when nothing is stored', () => {
    const auth = setup();
    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.user()).toBeNull();
  });

  it('logs in, exposes the user and persists the session', async () => {
    const auth = setup();
    const result = firstValueFrom(auth.login({ email: TEST_USER.email, password: 'pw' }));

    const req = http.expectOne(ApiPath.AuthLogin);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: TEST_USER.email, password: 'pw' });
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush(loginResponse());

    expect(await result).toEqual(TEST_USER);
    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.accessToken()).toBe(TEST_TOKEN);

    TestBed.tick(); // flush the persistence effect
    const stored = JSON.parse(localStorage.getItem(AuthStorageKey.Session)!);
    expect(stored.accessToken).toBe(TEST_TOKEN);
    expect(stored.expiresAt).toBeGreaterThan(Date.now() + (ONE_HOUR_S - 5) * 1000);
  });

  it('does not sign in when the login request fails', async () => {
    const auth = setup();
    const result = firstValueFrom(auth.login({ email: TEST_USER.email, password: 'bad' }));
    http.expectOne(ApiPath.AuthLogin).flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(result).rejects.toBeTruthy();
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('restores a valid stored session', () => {
    storeSession();
    const auth = setup();
    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.user()?.email).toBe(TEST_USER.email);
  });

  it('discards an expired stored session', () => {
    storeSession({ expiresAt: Date.now() - 1 });
    expect(setup().isAuthenticated()).toBe(false);
  });

  it('discards corrupted stored data', () => {
    localStorage.setItem(AuthStorageKey.Session, '{not json');
    expect(setup().isAuthenticated()).toBe(false);
  });

  it('logout clears the session and navigates to the login page', () => {
    storeSession();
    const auth = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    auth.logout();
    TestBed.tick();

    expect(auth.isAuthenticated()).toBe(false);
    expect(localStorage.getItem(AuthStorageKey.Session)).toBeNull();
    expect(navigate).toHaveBeenCalledWith(routeUrl(AppRoute.Login));
  });

  it('signs out automatically when the token expires', () => {
    vi.useFakeTimers();
    storeSession({ expiresAt: Date.now() + 10_000 });
    const auth = setup();
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    TestBed.tick();

    vi.advanceTimersByTime(9_999);
    expect(auth.isAuthenticated()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('refreshUser updates the stored user', async () => {
    storeSession();
    const auth = setup();
    const updated = { ...TEST_USER, roles: [UserRole.User, UserRole.Admin] };

    const result = firstValueFrom(auth.refreshUser());
    http.expectOne(ApiPath.AuthMe).flush({ data: updated });
    await result;

    expect(auth.user()?.roles).toEqual([UserRole.User, UserRole.Admin]);
  });
});
