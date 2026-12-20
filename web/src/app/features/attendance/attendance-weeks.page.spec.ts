import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiErrorCode, ApiPath, WeekStatus, type WeekSummary } from '@repa/shared';
import { TEST_SEASON } from '../../../testing/attendance-fixtures';
import { TEST_USER, storeSession } from '../../../testing/auth-fixtures';
import { query, queryAll, text } from '../../../testing/dom';
import { authInterceptor } from '../../core/auth/auth.interceptor';
import { AttendanceWeeksPage } from './attendance-weeks.page';

const summary = (weekNumber: number, startDate: string, status: WeekStatus, totalMinutes = 0): WeekSummary => ({
  seasonId: TEST_SEASON.id,
  weekNumber,
  startDate,
  endDate: startDate,
  status,
  entryCount: totalMinutes ? 2 : 0,
  totalMinutes,
});

describe('AttendanceWeeksPage', () => {
  let fixture: ComponentFixture<AttendanceWeeksPage>;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    storeSession({ user: TEST_USER });
    TestBed.configureTestingModule({
      imports: [AttendanceWeeksPage],
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AttendanceWeeksPage);
    await fixture.whenStable();
  });
  afterEach(() => http.verify());

  /** Newest first, as the API sends them. */
  const SEASON = [
    summary(6, '2026-10-19', WeekStatus.Draft, 90),
    summary(5, '2026-10-12', WeekStatus.Approved, 300),
    summary(4, '2026-10-05', WeekStatus.NotStarted),
    summary(3, '2026-09-28', WeekStatus.Returned, 120),
    summary(2, '2026-09-21', WeekStatus.Draft, 45),
    summary(1, '2026-09-14', WeekStatus.Submitted, 200),
  ];

  async function load(weeks: WeekSummary[] = SEASON): Promise<void> {
    http.expectOne(ApiPath.AttendanceWeeks).flush({ data: { season: TEST_SEASON, weeks } });
    await fixture.whenStable();
  }

  it('leads with this week and its next step', async () => {
    await load();
    const current = query<HTMLAnchorElement>(fixture, '[data-testid=current-week]')!;
    expect(current.textContent).toContain('Week 6');
    expect(current.textContent).toContain('1 h 30 min');
    expect(current.textContent).toContain('Continue');
    expect(current.getAttribute('href')).toBe('/attendance/6');
  });

  it('lists only earlier weeks that still need work, sent back first', async () => {
    await load();
    const todo = queryAll<HTMLAnchorElement>(fixture, '[data-testid=todo-week]');
    expect(todo.map((row) => row.querySelector('.week__title')!.textContent!.trim())).toEqual(['Week 3', 'Week 2', 'Week 4']);
    expect(todo[0]!.getAttribute('href')).toBe('/attendance/3');
    expect(text(fixture, '#todo-title')).toBe('Still to finish 3');
  });

  it('hides the to-do list when every earlier week is done', async () => {
    await load([summary(2, '2026-09-21', WeekStatus.NotStarted), summary(1, '2026-09-14', WeekStatus.Approved, 60)]);
    expect(query(fixture, '#todo-title')).toBeNull();
    expect(text(fixture, '[data-testid=current-week]')).toContain('Start this week');
  });

  it('shows the whole season as a calendar, month by month', async () => {
    await load();
    const months = queryAll(fixture, '.month');
    expect(months.map((m) => m.getAttribute('aria-label'))).toEqual(['September 2026', 'October 2026']);
    const cells = queryAll<HTMLAnchorElement>(fixture, '[data-testid=season-week]');
    expect(cells.map((c) => c.textContent!.trim())).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(cells[2]!.classList).toContain(`week-cell--${WeekStatus.Returned}`);
    expect(cells[2]!.getAttribute('aria-label')).toBe('Week 3, 28 Sep: Sent back, 2 h');
    expect(cells[5]!.classList).toContain('week-cell--current');
    expect(cells[5]!.getAttribute('aria-label')).toContain('this week');
    expect(cells[0]!.getAttribute('href')).toBe('/attendance/1');
    expect(text(fixture, '[data-testid=season-legend]')).toContain('Approved 1');
  });

  it('explains when no season is active', async () => {
    http.expectOne(ApiPath.AttendanceWeeks).flush(
      { error: { code: ApiErrorCode.NoActiveSeason, message: 'none' } },
      { status: 404, statusText: 'Not Found' },
    );
    await fixture.whenStable();
    expect(query(fixture, '[data-testid=no-season]')).not.toBeNull();
  });

  it('says when the season has not started yet', async () => {
    http.expectOne(ApiPath.AttendanceWeeks).flush({ data: { season: TEST_SEASON, weeks: [] } });
    await fixture.whenStable();
    expect(text(fixture, '[data-testid=not-started]')).toContain('starts on');
  });
});
