import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiPath, TokenType } from '@repa/shared';
import { TEST_TOKEN, storeSession } from '../../../testing/auth-fixtures';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

const EXTERNAL_URL = 'https://example.com/data';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let auth: AuthService;

  function setup(): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => httpMock.verify());

  it('adds the bearer token to API requests when signed in', () => {
    storeSession();
    setup();
    http.get(ApiPath.AuthMe).subscribe();
    const req = httpMock.expectOne(ApiPath.AuthMe);
    expect(req.request.headers.get('Authorization')).toBe(`${TokenType.Bearer} ${TEST_TOKEN}`);
    req.flush({});
  });

  it('sends no token when signed out', () => {
    setup();
    http.get(ApiPath.AuthMe).subscribe({ error: () => undefined });
    const req = httpMock.expectOne(ApiPath.AuthMe);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('never sends the token to other origins', () => {
    storeSession();
    setup();
    http.get(EXTERNAL_URL).subscribe();
    const req = httpMock.expectOne(EXTERNAL_URL);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('signs out when the API rejects the token', async () => {
    storeSession();
    setup();
    const result = firstValueFrom(http.get(ApiPath.AuthMe));
    httpMock.expectOne(ApiPath.AuthMe).flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(result).rejects.toBeTruthy();
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('does not sign out on 403 (signed in, just not allowed)', async () => {
    storeSession();
    setup();
    const result = firstValueFrom(http.post(ApiPath.Users, {}));
    httpMock.expectOne(ApiPath.Users).flush(null, { status: 403, statusText: 'Forbidden' });
    await expect(result).rejects.toBeTruthy();
    expect(auth.isAuthenticated()).toBe(true);
  });
});
