import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiPath, ApiQueryParam, WeekStatus, type ReviewWeekRow } from '@repa/shared';
import { TEST_SEASON, TEST_STUDENT } from '../../../testing/attendance-fixtures';
import { TEST_ADMIN, storeSession } from '../../../testing/auth-fixtures';
import { click, query, queryAll, text } from '../../../testing/dom';
import { authInterceptor } from '../../core/auth/auth.interceptor';
import { ReviewListPage } from './review-list.page';

const row = (id: string | null, firstName: string, cls: number, status: WeekStatus): ReviewWeekRow => ({
  id,
  seasonId: TEST_SEASON.id,
  weekNumber: 2,
  startDate: '2026-09-21',
  endDate: '2026-09-25',
  status,
  entryCount: id ? 1 : 0,
  totalMinutes: id ? 60 : 0,
  submittedAt: status === WeekStatus.Submitted ? '2026-09-25T10:00:00.000Z' : null,
  student: { ...TEST_STUDENT, id: firstName, firstName, class: cls },
});

const ROWS = [
  row('w1', 'Ada', 1, WeekStatus.Submitted),
  row(null, 'Bob', 2, WeekStatus.NotStarted),
  row('w3', 'Cleo', 2, WeekStatus.Approved),
];

describe('ReviewListPage', () => {
  let fixture: ComponentFixture<ReviewListPage>;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    storeSession({ user: TEST_ADMIN });
    TestBed.configureTestingModule({
      imports: [ReviewListPage],
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ReviewListPage);
    await fixture.whenStable();
    http.expectOne(ApiPath.Seasons).flush({ data: [TEST_SEASON] });
    http
      .expectOne((req) => req.url === ApiPath.ReviewWeeks)
      .flush({ data: { season: TEST_SEASON, weekNumber: 2, weekCount: 2, rows: ROWS } });
    await fixture.whenStable();
  });
  afterEach(() => http.verify());

  const select = async (testId: string, value: string) => {
    const el = query<HTMLSelectElement>(fixture, `[data-testid=${testId}]`)!;
    el.value = value;
    el.dispatchEvent(new Event('change'));
    await fixture.whenStable();
  };

  it('lists every student with a status and links only to started weeks', () => {
    const rows = queryAll(fixture, '[data-testid=review-row]');
    expect(rows).toHaveLength(3);
    expect(rows[0]!.textContent).toContain('Submitted');
    expect(rows[1]!.textContent).toContain('Not started');
    expect(rows[1]!.querySelector('a')).toBeNull();
    expect(rows[0]!.querySelector('a')!.getAttribute('href')).toBe('/review/w1');
    expect(text(fixture, `[data-testid=status-chip-${WeekStatus.Submitted}]`)).toBe('Submitted 1');
    expect(text(fixture, '[data-testid=status-chip-all]')).toBe('All 3');
  });

  it('filters by class and status without reloading', async () => {
    await select('class-filter', '2');
    expect(queryAll(fixture, '[data-testid=review-row]')).toHaveLength(2);
    expect(text(fixture, '[data-testid=status-chip-all]')).toBe('All 2');
    await click(fixture, `[data-testid=status-chip-${WeekStatus.Approved}]`);
    expect(queryAll(fixture, '[data-testid=review-row]')).toHaveLength(1);
    await click(fixture, `[data-testid=status-chip-${WeekStatus.Draft}]`);
    expect(text(fixture, '[data-testid=empty]')).toContain('No students match');
    await click(fixture, '[data-testid=empty] button');
    expect(queryAll(fixture, '[data-testid=review-row]')).toHaveLength(3);
  });

  it('toggles a status chip off when pressed again', async () => {
    const chip = `[data-testid=status-chip-${WeekStatus.Submitted}]`;
    await click(fixture, chip);
    expect(query(fixture, chip)!.getAttribute('aria-pressed')).toBe('true');
    expect(queryAll(fixture, '[data-testid=review-row]')).toHaveLength(1);
    await click(fixture, chip);
    expect(queryAll(fixture, '[data-testid=review-row]')).toHaveLength(3);
  });

  it('reloads for another week', async () => {
    await select('week-filter', '1');
    const req = http.expectOne((r) => r.url === ApiPath.ReviewWeeks);
    expect(req.request.params.get(ApiQueryParam.WeekNumber)).toBe('1');
    req.flush({ data: { season: TEST_SEASON, weekNumber: 1, weekCount: 2, rows: [] } });
    await fixture.whenStable();
    expect(text(fixture, '.page__subtitle')).toContain('Week 1');
  });
});
