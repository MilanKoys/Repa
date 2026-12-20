import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ApiErrorCode, ApiPath, WebQueryParam } from '@repa/shared';
import { storeSession } from '../../../../testing/auth-fixtures';
import { query, settle, submitForm, text, typeInto } from '../../../../testing/dom';
import { AppQueryParam } from '../../../core/app-route';
import { authInterceptor } from '../../../core/auth/auth.interceptor';
import { AuthService } from '../../../core/auth/auth.service';
import { ResetPasswordPage } from './reset-password.page';

const TOKEN = 'reset-token-from-email';
const NEW_PASSWORD = 'my-new-password';

describe('ResetPasswordPage', () => {
  let fixture: ComponentFixture<ResetPasswordPage>;
  let http: HttpTestingController;
  let router: Router;

  async function setup(token: string | null = TOKEN): Promise<void> {
    TestBed.configureTestingModule({
      imports: [ResetPasswordPage],
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    router = TestBed.inject(Router);
    await router.navigate([], { queryParams: token ? { [WebQueryParam.Token]: token } : {} });
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ResetPasswordPage);
    await fixture.whenStable();
  }

  async function fill(password: string, confirm = password): Promise<void> {
    await typeInto(fixture, '#password', password);
    await typeInto(fixture, '#confirmPassword', confirm);
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => http.verify());

  it('explains that a link without a token is invalid', async () => {
    await setup(null);
    expect(text(fixture, 'h1')).toBe('Link not valid');
    expect(query(fixture, 'form')).toBeNull();
    expect(query<HTMLAnchorElement>(fixture, '.auth-card__footer a')!.getAttribute('href')).toBe('/forgot-password');
  });

  it('enforces the password rules', async () => {
    await setup();
    await fill('short');
    expect(text(fixture, '#password-hint')).toBe('Password must be at least 8 characters');
  });

  it('requires both passwords to match', async () => {
    await setup();
    await fill(NEW_PASSWORD, 'something-else');
    await submitForm(fixture);
    expect(text(fixture, '#confirm-error')).toBe('Passwords do not match');
    http.expectNone(ApiPath.AuthResetPassword);
  });

  it('resets the password and sends the user to sign in with a confirmation', async () => {
    await setup();
    await fill(NEW_PASSWORD);
    await submitForm(fixture);

    const req = http.expectOne(ApiPath.AuthResetPassword);
    expect(req.request.body).toEqual({ token: TOKEN, password: NEW_PASSWORD });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);

    expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { [AppQueryParam.PasswordReset]: true } });
  });

  it('signs out a session in this browser, since the password change ended it', async () => {
    storeSession();
    await setup();
    await fill(NEW_PASSWORD);
    await submitForm(fixture);
    http.expectOne(ApiPath.AuthResetPassword).flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    expect(TestBed.inject(AuthService).isAuthenticated()).toBe(false);
  });

  it('switches to the invalid-link state when the token was rejected', async () => {
    await setup();
    await fill(NEW_PASSWORD);
    await submitForm(fixture);
    http.expectOne(ApiPath.AuthResetPassword).flush(
      { error: { code: ApiErrorCode.InvalidResetToken, message: '' } },
      { status: 400, statusText: 'Bad Request' },
    );
    await settle(fixture);
    expect(query(fixture, '[data-testid=invalid-link]')).not.toBeNull();
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
