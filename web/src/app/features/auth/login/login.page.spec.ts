import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ApiErrorCode, ApiPath } from '@repa/shared';
import { TEST_USER, loginResponse } from '../../../../testing/auth-fixtures';
import { AppQueryParam } from '../../../core/app-route';
import { authInterceptor } from '../../../core/auth/auth.interceptor';
import { AuthService } from '../../../core/auth/auth.service';
import { LoginPage } from './login.page';

const PASSWORD = 'correct horse battery staple';

describe('LoginPage', () => {
  let fixture: ComponentFixture<LoginPage>;
  let el: HTMLElement;
  let http: HttpTestingController;
  let router: Router;

  async function setup(queryParams: Record<string, string> = {}): Promise<void> {
    TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    router = TestBed.inject(Router);
    await router.navigate([], { queryParams });
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LoginPage);
    el = fixture.nativeElement;
    await fixture.whenStable();
  }

  const input = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!;
  const submitButton = () => el.querySelector<HTMLButtonElement>('button[type=submit]')!;

  async function type(id: string, value: string): Promise<void> {
    const field = input(id);
    field.value = value;
    field.dispatchEvent(new Event('input'));
    field.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
  }

  async function submitForm(): Promise<void> {
    el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
  }

  /**
   * Waits for the async submit handler to finish after a response is flushed.
   * fixture.whenStable() alone does not track the handler's promise chain.
   */
  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => http.verify());

  it('renders email and password fields with correct autocomplete hints', async () => {
    await setup();
    expect(input('email').type).toBe('email');
    expect(input('email').autocomplete).toBe('username');
    expect(input('password').type).toBe('password');
    expect(input('password').autocomplete).toBe('current-password');
  });

  it('shows validation errors and sends nothing when submitted empty', async () => {
    await setup();
    await submitForm();

    expect(el.querySelector('#email-error')?.textContent).toContain('Invalid email address');
    expect(el.querySelector('#password-error')?.textContent).toContain('Password is required');
    expect(input('email').getAttribute('aria-invalid')).toBe('true');
    expect(input('email').getAttribute('aria-describedby')).toBe('email-error');
    http.expectNone(ApiPath.AuthLogin);
  });

  it('does not show errors before the user interacts', async () => {
    await setup();
    expect(el.querySelector('.field__error')).toBeNull();
  });

  it('shows an email error after leaving an invalid email field', async () => {
    await setup();
    await type('email', 'not-an-email');
    expect(el.querySelector('#email-error')).not.toBeNull();
  });

  it('logs in and navigates home', async () => {
    await setup();
    await type('email', TEST_USER.email);
    await type('password', PASSWORD);
    await submitForm();

    const req = http.expectOne(ApiPath.AuthLogin);
    expect(req.request.body).toEqual({ email: TEST_USER.email, password: PASSWORD });
    req.flush(loginResponse());
    await settle();

    expect(TestBed.inject(AuthService).isAuthenticated()).toBe(true);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('returns to the page the user originally requested', async () => {
    await setup({ [AppQueryParam.ReturnUrl]: '/reports' });
    await type('email', TEST_USER.email);
    await type('password', PASSWORD);
    await submitForm();
    http.expectOne(ApiPath.AuthLogin).flush(loginResponse());
    await settle();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/reports');
  });

  it('ignores an off-site returnUrl', async () => {
    await setup({ [AppQueryParam.ReturnUrl]: '//evil.example' });
    await type('email', TEST_USER.email);
    await type('password', PASSWORD);
    await submitForm();
    http.expectOne(ApiPath.AuthLogin).flush(loginResponse());
    await settle();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('disables the button while signing in', async () => {
    await setup();
    await type('email', TEST_USER.email);
    await type('password', PASSWORD);
    await submitForm();

    expect(submitButton().disabled).toBe(true);
    expect(submitButton().textContent).toContain('Signing in');

    http.expectOne(ApiPath.AuthLogin).flush(loginResponse());
    await settle();
    expect(submitButton().disabled).toBe(false);
  });

  it('shows a friendly message for wrong credentials', async () => {
    await setup();
    await type('email', TEST_USER.email);
    await type('password', 'wrong-password');
    await submitForm();

    http.expectOne(ApiPath.AuthLogin).flush(
      { error: { code: ApiErrorCode.InvalidCredentials, message: 'Invalid email or password' } },
      { status: 401, statusText: 'Unauthorized' },
    );
    await settle();

    const alert = el.querySelector('[role=alert]');
    expect(alert?.textContent).toContain('Incorrect email or password.');
    expect(TestBed.inject(AuthService).isAuthenticated()).toBe(false);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('shows a connection message when the server is unreachable', async () => {
    await setup();
    await type('email', TEST_USER.email);
    await type('password', PASSWORD);
    await submitForm();

    http.expectOne(ApiPath.AuthLogin).error(new ProgressEvent('error'), { status: 0 });
    await settle();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('Cannot reach the server');
  });

  it('clears the previous error on a new attempt', async () => {
    await setup();
    await type('email', TEST_USER.email);
    await type('password', 'wrong-password');
    await submitForm();
    http.expectOne(ApiPath.AuthLogin).flush(
      { error: { code: ApiErrorCode.InvalidCredentials, message: '' } },
      { status: 401, statusText: 'Unauthorized' },
    );
    await settle();
    expect(el.querySelector('[role=alert]')).not.toBeNull();

    await submitForm();
    expect(el.querySelector('[role=alert]')).toBeNull();
    http.expectOne(ApiPath.AuthLogin).flush(loginResponse());
  });

  it('links to the forgot password page', async () => {
    await setup();
    expect(el.querySelector('[data-testid=forgot-password-link]')?.getAttribute('href')).toBe('/forgot-password');
  });

  it('confirms a successful password reset', async () => {
    await setup({ [AppQueryParam.PasswordReset]: 'true' });
    expect(el.querySelector('[data-testid=reset-success]')?.textContent).toContain('Your password has been changed');
  });

  it('does not show the reset confirmation normally', async () => {
    await setup();
    expect(el.querySelector('[data-testid=reset-success]')).toBeNull();
  });

  it('toggles password visibility', async () => {
    await setup();
    const toggle = el.querySelector<HTMLButtonElement>('.field__action')!;
    expect(toggle.getAttribute('aria-pressed')).toBe('false');

    toggle.click();
    await settle();
    expect(input('password').type).toBe('text');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');

    toggle.click();
    await fixture.whenStable();
    expect(input('password').type).toBe('password');
  });
});
