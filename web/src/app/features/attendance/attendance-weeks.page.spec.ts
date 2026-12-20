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

  it('lists weeks with status and links to each', async () => {
    http.expectOne(ApiPath.AttendanceWeeks).flush({
      data: {
        season: TEST_SEASON,
        weeks: [summary(2, '2026-09-21', WeekStatus.Draft, 90), summary(1, '2026-09-14', WeekStatus.Approved, 300)],
      },
    });
    await fixture.whenStable();
    const rows = queryAll<HTMLAnchorElement>(fixture, '[data-testid=week]');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain('Week 2');
    expect(rows[0]!.textContent).toContain('This week');
    expect(rows[0]!.textContent).toContain('1 h 30 min');
    expect(rows[1]!.textContent).toContain('Approved');
    expect(rows[1]!.getAttribute('href')).toBe('/attendance/1');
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
