import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ApiErrorCode, ApiPath, UserRole, buildApiPath, type User } from '@repa/shared';
import { TEST_ADMIN, TEST_USER, storeSession } from '../../../testing/auth-fixtures';
import { query, settle, submitForm, text, typeInto } from '../../../testing/dom';
import { authInterceptor } from '../../core/auth/auth.interceptor';
import { ToastService } from '../../core/ui/toast.service';
import { UserFormPage } from './user-form.page';

const PASSWORD = 'initial-password-1';

describe('UserFormPage', () => {
  let fixture: ComponentFixture<UserFormPage>;
  let http: HttpTestingController;
  let router: Router;

  async function setup(id?: string): Promise<void> {
    storeSession({ user: TEST_ADMIN });
    TestBed.configureTestingModule({
      imports: [UserFormPage],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(UserFormPage);
    if (id) fixture.componentRef.setInput('id', id);
    await fixture.whenStable();
  }

  async function loadUser(user: User): Promise<void> {
    http.expectOne(buildApiPath(ApiPath.UserById, { id: user.id })).flush({ data: user });
    await fixture.whenStable();
  }

  const input = (id: string) => query<HTMLInputElement>(fixture, `#${id}`)!;
  const roleBox = (role: UserRole) => query<HTMLInputElement>(fixture, `[data-role=${role}]`)!;

  async function setRole(role: UserRole, checked: boolean): Promise<void> {
    const box = roleBox(role);
    box.checked = checked;
    box.dispatchEvent(new Event('change'));
    await fixture.whenStable();
  }

  async function fillValidUser(): Promise<void> {
    await typeInto(fixture, '#firstName', 'Alan');
    await typeInto(fixture, '#lastName', 'Turing');
    await typeInto(fixture, '#email', 'alan@test.local');
    await typeInto(fixture, '#class', '4');
    await typeInto(fixture, '#password', PASSWORD);
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => http.verify());

  describe('creating', () => {
    it('shows who is being added in the header as the form is filled', async () => {
      await setup();
      expect(text(fixture, '.user-card__name')).toBe('New user');
      expect(text(fixture, '.user-card__avatar')).toBe('?');
      await typeInto(fixture, '#firstName', 'Alan');
      await typeInto(fixture, '#lastName', 'Turing');
      await typeInto(fixture, '#class', '4');
      expect(text(fixture, '.user-card__name')).toBe('Alan Turing');
      expect(text(fixture, '.user-card__avatar')).toBe('AT');
      expect(text(fixture, '.user-card__meta')).toContain('Class 4');
    });

    it('starts empty with the user role selected', async () => {
      await setup();
      expect(text(fixture, 'h1')).toBe('Add user');
      expect(input('email').value).toBe('');
      expect(roleBox(UserRole.User).checked).toBe(true);
      expect(roleBox(UserRole.Admin).checked).toBe(false);
    });

    it('shows every validation error and sends nothing when submitted empty', async () => {
      await setup();
      await setRole(UserRole.User, false);
      await submitForm(fixture);

      expect(text(fixture, '#firstName-error')).toBe('First name is required');
      expect(text(fixture, '#lastName-error')).toBe('Last name is required');
      expect(text(fixture, '#email-error')).toBe('Invalid email address');
      expect(text(fixture, '#class-error')).toBe('Class is required');
      expect(text(fixture, '#password-hint')).toBe('Password must be at least 8 characters');
      expect(text(fixture, '#roles-error')).toBe('At least one role is required');
      http.expectNone(ApiPath.Users);
    });

    it.each([
      ['0', 'Class must be at least 1'],
      ['2.5', 'Class must be a whole number'],
      ['1001', 'Class must be at most 1000'],
    ])('validates class %s', async (value, message) => {
      await setup();
      await typeInto(fixture, '#class', value);
      expect(text(fixture, '#class-error')).toBe(message);
    });

    it('creates the user, then returns to the list with a confirmation', async () => {
      await setup();
      const toast = vi.spyOn(TestBed.inject(ToastService), 'success');
      await fillValidUser();
      await setRole(UserRole.Admin, true);
      await submitForm(fixture);

      const req = http.expectOne(ApiPath.Users);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        email: 'alan@test.local',
        firstName: 'Alan',
        lastName: 'Turing',
        class: 4,
        password: PASSWORD,
        roles: [UserRole.User, UserRole.Admin],
      });
      req.flush({ data: { ...TEST_USER, firstName: 'Alan', lastName: 'Turing' } }, { status: 201, statusText: 'Created' });
      await settle(fixture);

      expect(toast).toHaveBeenCalledWith('Alan Turing was added.');
      expect(router.navigateByUrl).toHaveBeenCalledWith('/users');
    });

    it('shows a taken email on the email field', async () => {
      await setup();
      await fillValidUser();
      await submitForm(fixture);

      http.expectOne(ApiPath.Users).flush(
        { error: { code: ApiErrorCode.Conflict, message: 'A user with this email already exists' } },
        { status: 409, statusText: 'Conflict' },
      );
      await settle(fixture);

      expect(text(fixture, '#email-error')).toBe('This email is already used by another user');
      expect(router.navigateByUrl).not.toHaveBeenCalled();
    });

    it('shows other failures in an alert', async () => {
      await setup();
      await fillValidUser();
      await submitForm(fixture);
      http.expectOne(ApiPath.Users).flush(null, { status: 500, statusText: 'Server Error' });
      await settle(fixture);
      expect(text(fixture, '[data-testid=server-error]')).toContain('Something went wrong');
    });
  });

  describe('editing', () => {
    it('loads the user into the form', async () => {
      await setup(TEST_USER.id);
      expect(text(fixture, '[role=status]')).toContain('Loading user');
      await loadUser(TEST_USER);

      expect(text(fixture, 'h1')).toBe('Edit user');
      expect(input('firstName').value).toBe('Ada');
      expect(input('email').value).toBe(TEST_USER.email);
      expect(input('class').value).toBe('3');
      expect(input('password').value).toBe('');
      expect(roleBox(UserRole.User).checked).toBe(true);
    });

    it('renders the whole form for a user saved before classes existed', async () => {
      const legacyUser = { ...TEST_USER } as Partial<User>;
      delete legacyUser.class;
      await setup(TEST_USER.id);
      await loadUser(legacyUser as User);

      expect(input('class').value).toBe('');
      expect(text(fixture, 'label[for=password]')).toBe('New password');
      expect(roleBox(UserRole.User).checked).toBe(true);
      expect(text(fixture, 'button[type=submit]')).toBe('Save changes');

      await submitForm(fixture);
      expect(text(fixture, '#class-error')).toBe('Class is required');
      http.expectNone(buildApiPath(ApiPath.UserById, { id: TEST_USER.id }));
    });

    it('sends only the changed fields and keeps the password when left empty', async () => {
      await setup(TEST_USER.id);
      await loadUser(TEST_USER);
      await typeInto(fixture, '#class', '5');
      await typeInto(fixture, '#lastName', 'Byron');
      await submitForm(fixture);

      const req = http.expectOne(buildApiPath(ApiPath.UserById, { id: TEST_USER.id }));
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ class: 5, lastName: 'Byron' });
      req.flush({ data: { ...TEST_USER, class: 5, lastName: 'Byron' } });
      await settle(fixture);
      expect(router.navigateByUrl).toHaveBeenCalledWith('/users');
    });

    it('sends a new password when one is entered', async () => {
      await setup(TEST_USER.id);
      await loadUser(TEST_USER);
      await typeInto(fixture, '#password', 'replacement-pass');
      await submitForm(fixture);

      const req = http.expectOne(buildApiPath(ApiPath.UserById, { id: TEST_USER.id }));
      expect(req.request.body).toEqual({ password: 'replacement-pass' });
      req.flush({ data: TEST_USER });
      await settle(fixture);
    });

    it('rejects a too-short new password', async () => {
      await setup(TEST_USER.id);
      await loadUser(TEST_USER);
      await typeInto(fixture, '#password', 'short');
      expect(text(fixture, '#password-hint')).toContain('or empty to keep the current one');
    });

    it('disables an account from the edit form', async () => {
      await setup(TEST_USER.id);
      await loadUser(TEST_USER);
      const toggle = query<HTMLInputElement>(fixture, '[data-testid=disabled-toggle]')!;
      toggle.click();
      await settle(fixture);
      await submitForm(fixture);

      const req = http.expectOne(buildApiPath(ApiPath.UserById, { id: TEST_USER.id }));
      expect(req.request.body).toEqual({ disabled: true });
      req.flush({ data: { ...TEST_USER, disabled: true } });
      await settle(fixture);
    });

    it('offers no disable toggle on your own account or a new user', async () => {
      await setup(TEST_ADMIN.id);
      await loadUser(TEST_ADMIN);
      expect(query(fixture, '[data-testid=disabled-toggle]')).toBeNull();
    });

    it('locks the admin role when editing yourself', async () => {
      await setup(TEST_ADMIN.id);
      await loadUser(TEST_ADMIN);
      expect(roleBox(UserRole.Admin).disabled).toBe(true);
      expect(roleBox(UserRole.User).disabled).toBe(false);
    });

    it('does not lock roles when editing someone else', async () => {
      await setup(TEST_USER.id);
      await loadUser(TEST_USER);
      expect(roleBox(UserRole.Admin).disabled).toBe(false);
    });

    it('shows an error if the user does not exist', async () => {
      await setup('65f0000000000000000000ff');
      http
        .expectOne(buildApiPath(ApiPath.UserById, { id: '65f0000000000000000000ff' }))
        .flush({ error: { code: ApiErrorCode.NotFound, message: '' } }, { status: 404, statusText: 'Not Found' });
      await fixture.whenStable();
      expect(text(fixture, '[role=alert]')).toBe('It looks like this no longer exists.');
      expect(query(fixture, 'form')).toBeNull();
    });
  });
});
