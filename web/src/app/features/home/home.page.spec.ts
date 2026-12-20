import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ApiErrorCode, ApiPath, WeekStatus, buildApiPath, type ReviewWeekRow, type WeekSummary } from '@repa/shared';
import { TEST_SEASON, TEST_STUDENT, testWeek } from '../../../testing/attendance-fixtures';
import { TEST_ADMIN, TEST_USER, storeSession } from '../../../testing/auth-fixtures';
import { click, query, queryAll, text } from '../../../testing/dom';
import { authInterceptor } from '../../core/auth/auth.interceptor';
import { ReviewFilters } from '../review/review-list.page';
import { HomePage } from './home.page';

const week = (weekNumber: number, status: WeekStatus): WeekSummary => ({
  seasonId: TEST_SEASON.id,
  weekNumber,
  startDate: '2026-09-14',
  endDate: '2026-09-18',
  status,
  entryCount: status === WeekStatus.NotStarted ? 0 : 2,
  totalMinutes: status === WeekStatus.NotStarted ? 0 : 90,
});

const row = (id: string, status: WeekStatus): ReviewWeekRow => ({
  ...week(3, status),
  id,
  submittedAt: null,
  student: { ...TEST_STUDENT, id },
});

describe('HomePage', () => {
  let fixture: ComponentFixture<HomePage>;
  let http: HttpTestingController;

  async function setup(user: typeof TEST_USER): Promise<void> {
    localStorage.clear();
    storeSession({ user });
    TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(HomePage);
    await fixture.whenStable();
    http.expectOne(ApiPath.AuthMe).flush({ data: user });
  }

  afterEach(() => http.verify());

  describe('for a student', () => {
    beforeEach(() => setup(TEST_USER));

    it('puts this week first with the next step, then the season ribbon', async () => {
      http.expectOne(ApiPath.AttendanceWeeks).flush({
        data: {
          season: TEST_SEASON,
          weeks: [week(3, WeekStatus.Draft), week(2, WeekStatus.Approved), week(1, WeekStatus.Returned)],
        },
      });
      await fixture.whenStable();
      // This week's entries load next, for the Monday-Friday strip.
      http.expectOne(buildApiPath(ApiPath.AttendanceWeek, { weekNumber: '3' })).flush({ data: testWeek({ weekNumber: 3 }) });
      await fixture.whenStable();
      expect(query(fixture, 'app-week-band')).not.toBeNull();
      expect(text(fixture, '[data-testid=current-week]')).toContain('week 3');
      expect(text(fixture, '[data-testid=current-week-action]')).toBe('Continue this week');
      expect(query(fixture, '[data-testid=current-week-action]')!.getAttribute('href')).toBe('/attendance/3');
      // The season ribbon: one cell per week, newest first in the DOM, each labelled with its status.
      const cells = queryAll(fixture, '[data-testid=season-week]');
      expect(cells).toHaveLength(3);
      expect(cells[0]!.getAttribute('aria-label')).toContain('this week');
      expect(cells[2]!.getAttribute('aria-label')).toBe('Week 1: Sent back');
      expect(cells[2]!.getAttribute('href')).toBe('/attendance/1');
      expect(text(fixture, '[data-testid=ribbon-hint]')).toBe('1 earlier week still to finish');
    });

    it('explains when no season is active', async () => {
      http.expectOne(ApiPath.AttendanceWeeks).flush(
        { error: { code: ApiErrorCode.NoActiveSeason, message: 'none' } },
        { status: 404, statusText: 'Not Found' },
      );
      await fixture.whenStable();
      expect(query(fixture, '[data-testid=no-season]')).not.toBeNull();
    });
  });

  describe('for an admin', () => {
    beforeEach(() => setup(TEST_ADMIN));

    it('counts the weeks waiting and opens review filtered to them', async () => {
      http.expectOne(ApiPath.ReviewWeeks).flush({
        data: {
          season: TEST_SEASON,
          weekNumber: 3,
          weekCount: 3,
          rows: [row('a', WeekStatus.Submitted), row('b', WeekStatus.Submitted), row('c', WeekStatus.Draft)],
        },
      });
      await fixture.whenStable();
      expect(text(fixture, '[data-testid=review-overview] h3')).toBe('2 weeks are waiting for review');
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      await click(fixture, '[data-testid=review-action]');
      expect(TestBed.inject(ReviewFilters).status()).toBe(WeekStatus.Submitted);
    });

    it('says when nothing is waiting', async () => {
      http.expectOne(ApiPath.ReviewWeeks).flush({
        data: { season: TEST_SEASON, weekNumber: 3, weekCount: 3, rows: [row('c', WeekStatus.Approved)] },
      });
      await fixture.whenStable();
      expect(text(fixture, '[data-testid=review-overview] h3')).toBe('Nothing waiting for review');
    });
  });
});
