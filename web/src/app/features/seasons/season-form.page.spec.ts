import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ApiErrorCode, ApiPath, buildApiPath } from '@repa/shared';
import { TEST_SEASON } from '../../../testing/attendance-fixtures';
import { TEST_ADMIN, storeSession } from '../../../testing/auth-fixtures';
import { query, settle, submitForm, text, typeInto } from '../../../testing/dom';
import { authInterceptor } from '../../core/auth/auth.interceptor';
import { SeasonFormPage } from './season-form.page';

describe('SeasonFormPage', () => {
  let fixture: ComponentFixture<SeasonFormPage>;
  let http: HttpTestingController;
  let router: Router;

  async function setup(id?: string): Promise<void> {
    localStorage.clear();
    storeSession({ user: TEST_ADMIN });
    TestBed.configureTestingModule({
      imports: [SeasonFormPage],
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(SeasonFormPage);
    if (id) fixture.componentRef.setInput('id', id);
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('shows which Monday week 1 starts on', async () => {
    await setup();
    await typeInto(fixture, '#startDate', '2026-09-17');
    expect(text(fixture, '[data-testid=week-one]')).toContain('Monday 14 September 2026');
  });

  it('creates a season and goes back to the list', async () => {
    await setup();
    await typeInto(fixture, '#name', '2026/27');
    await typeInto(fixture, '#startDate', '2026-09-14');
    await submitForm(fixture);
    const req = http.expectOne(ApiPath.Seasons);
    expect(req.request.body).toEqual({ name: '2026/27', startDate: '2026-09-14', endDate: null });
    req.flush({ data: TEST_SEASON });
    await settle(fixture);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/seasons');
  });

  it('validates required fields and the end date', async () => {
    await setup();
    await typeInto(fixture, '#startDate', '2026-09-14');
    await typeInto(fixture, '#endDate', '2026-09-01');
    await submitForm(fixture);
    await settle(fixture);
    expect(text(fixture, '#name-error')).toBe('Name is required');
    expect(text(fixture, '#endDate-hint')).toBe('End date must be on or after the start date');
    http.expectNone(ApiPath.Seasons);
  });

  it('edits an existing season', async () => {
    await setup(TEST_SEASON.id);
    http.expectOne(ApiPath.Seasons).flush({ data: [TEST_SEASON] });
    await fixture.whenStable();
    expect(query<HTMLInputElement>(fixture, '#name')!.value).toBe('2026/27');
    await typeInto(fixture, '#endDate', '2027-06-30');
    await submitForm(fixture);
    const req = http.expectOne(buildApiPath(ApiPath.SeasonById, { id: TEST_SEASON.id }));
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body.endDate).toBe('2027-06-30');
    req.flush({ data: { ...TEST_SEASON, endDate: '2027-06-30' } });
    await settle(fixture);
    expect(router.navigateByUrl).toHaveBeenCalled();
  });

  it('shows a conflict from the API', async () => {
    await setup(TEST_SEASON.id);
    http.expectOne(ApiPath.Seasons).flush({ data: [TEST_SEASON] });
    await fixture.whenStable();
    await typeInto(fixture, '#startDate', '2026-09-21');
    await submitForm(fixture);
    http
      .expectOne(buildApiPath(ApiPath.SeasonById, { id: TEST_SEASON.id }))
      .flush({ error: { code: ApiErrorCode.SeasonInUse, message: 'x' } }, { status: 409, statusText: 'Conflict' });
    await settle(fixture);
    expect(text(fixture, '[data-testid=server-error]')).toContain('in use');
  });
});
