import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiPath } from '@repa/shared';
import { query, settle, submitForm, text, typeInto } from '../../../../testing/dom';
import { authInterceptor } from '../../../core/auth/auth.interceptor';
import { ForgotPasswordPage } from './forgot-password.page';

describe('ForgotPasswordPage', () => {
  let fixture: ComponentFixture<ForgotPasswordPage>;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [ForgotPasswordPage],
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ForgotPasswordPage);
    await fixture.whenStable();
  });
  afterEach(() => http.verify());

  it('validates the email before sending', async () => {
    await submitForm(fixture);
    expect(text(fixture, '#email-error')).toBe('Invalid email address');
    http.expectNone(ApiPath.AuthForgotPassword);
  });

  it('requests a reset link and confirms without revealing whether the account exists', async () => {
    await typeInto(fixture, '#email', ' ada@test.local ');
    await submitForm(fixture);

    const req = http.expectOne(ApiPath.AuthForgotPassword);
    expect(req.request.method).toBe('POST');
    // Email inputs strip surrounding whitespace themselves.
    expect(req.request.body).toEqual({ email: 'ada@test.local' });
    req.flush(null, { status: 202, statusText: 'Accepted' });
    await settle(fixture);

    expect(text(fixture, 'h1')).toBe('Check your email');
    expect(text(fixture, '[data-testid=sent]')).toContain('If an account exists for ada@test.local');
    expect(query(fixture, 'form')).toBeNull();
  });

  it('shows connection problems', async () => {
    await typeInto(fixture, '#email', 'ada@test.local');
    await submitForm(fixture);
    http.expectOne(ApiPath.AuthForgotPassword).error(new ProgressEvent('error'), { status: 0 });
    await settle(fixture);
    expect(text(fixture, '[data-testid=server-error]')).toContain('Cannot reach the server');
  });

  it('links back to sign in', () => {
    const link = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')].find((a) =>
      a.textContent?.includes('Back to sign in'),
    );
    expect(link?.getAttribute('href')).toBe('/login');
  });
});
