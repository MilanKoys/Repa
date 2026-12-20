import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiPath, ApiQueryParam, WeekStatus, type ReviewWeekRow } from '@repa/shared';
import { TEST_SEASON, TEST_STUDENT } from '../../../testing/attendance-fixtures';
import { TEST_ADMIN, storeSession } from '../../../testing/auth-fixtures';
import { click, query, queryAll, text } from '../../../testing/dom';
import { authInterceptor } from '../../core/auth/auth.interceptor';
import { QUEUE_PREVIEW, REVIEW_PAGE_SIZE, ReviewListPage, ReviewStorageKey } from './review-list.page';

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

  /** The admin is in class 1; most tests look at every class. */
  const showAllClasses = () => click(fixture, '[data-testid=only-my-class]');

  const select = async (testId: string, value: string) => {
    const el = query<HTMLSelectElement>(fixture, `[data-testid=${testId}]`)!;
    el.value = value;
    el.dispatchEvent(new Event('change'));
    await fixture.whenStable();
  };

  it('lists every student with a status and links only to started weeks', async () => {
    await showAllClasses();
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
    await showAllClasses();
    await select('class-filter', '2');
    expect(queryAll(fixture, '[data-testid=review-row]')).toHaveLength(2);
    expect(text(fixture, '[data-testid=status-chip-all]')).toBe('All 2');
    await click(fixture, `[data-testid=status-chip-${WeekStatus.Approved}]`);
    expect(queryAll(fixture, '[data-testid=review-row]')).toHaveLength(1);
    // A status nobody in the class has can't be picked.
    expect(query<HTMLButtonElement>(fixture, `[data-testid=status-chip-${WeekStatus.Draft}]`)!.disabled).toBe(true);
    const search = query<HTMLInputElement>(fixture, '[data-testid=student-search]')!;
    search.value = 'nobody';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(text(fixture, '[data-testid=empty]')).toContain('No students match');
    await click(fixture, '[data-testid=empty] button');
    expect(queryAll(fixture, '[data-testid=review-row]')).toHaveLength(3);
  });

  it('toggles a status chip off when pressed again', async () => {
    await showAllClasses();
    const chip = `[data-testid=status-chip-${WeekStatus.Submitted}]`;
    await click(fixture, chip);
    expect(query(fixture, chip)!.getAttribute('aria-pressed')).toBe('true');
    expect(queryAll(fixture, '[data-testid=review-row]')).toHaveLength(1);
    await click(fixture, chip);
    expect(queryAll(fixture, '[data-testid=review-row]')).toHaveLength(3);
  });

  it('puts submitted weeks in a waiting list above the table, scoped by class', async () => {
    await showAllClasses();
    const waiting = queryAll(fixture, '[data-testid=waiting-week]');
    expect(waiting).toHaveLength(1);
    expect(waiting[0]!.textContent).toContain('Ada');
    expect(waiting[0]!.getAttribute('href')).toBe('/review/w1');
    expect(text(fixture, '#queue-title')).toBe('1 week is waiting for you');
    // The status chips filter the table, not the waiting list.
    await click(fixture, `[data-testid=status-chip-${WeekStatus.Approved}]`);
    expect(queryAll(fixture, '[data-testid=waiting-week]')).toHaveLength(1);
    // Class 2 has nothing submitted, so the list gives way to an all-clear line.
    await select('class-filter', '2');
    expect(query(fixture, '[data-testid=waiting-queue]')).toBeNull();
    expect(text(fixture, '[data-testid=queue-clear]')).toContain('Nothing is waiting');
  });

  describe('only my class', () => {
    it('starts with only the admin\'s class and remembers the choice', async () => {
      const toggle = query<HTMLInputElement>(fixture, '[data-testid=only-my-class]')!;
      expect(toggle.checked).toBe(true);
      expect(toggle.closest('label')!.textContent).toContain('Only my class (1)');
      expect(queryAll(fixture, '[data-testid=review-row]').map((r) => r.textContent)).toEqual([expect.stringContaining('Ada')]);
      expect(query(fixture, '[data-testid=class-filter]')).toBeNull();
      expect(text(fixture, '.page__subtitle')).toContain('Class 1');
      expect(text(fixture, '[data-testid=status-chip-all]')).toBe('All 1');

      await showAllClasses();
      expect(queryAll(fixture, '[data-testid=review-row]')).toHaveLength(3);
      expect(query(fixture, '[data-testid=class-filter]')).not.toBeNull();
      expect(localStorage.getItem(ReviewStorageKey.OnlyMyClass)).toBe('false');
    });

    it('offers all classes when the admin\'s class has no students', async () => {
      await click(fixture, '[data-testid=week-prev]');
      http.expectOne((r) => r.url === ApiPath.ReviewWeeks).flush({
        data: { season: TEST_SEASON, weekNumber: 1, weekCount: 2, rows: [row(null, 'Bob', 2, WeekStatus.NotStarted)] },
      });
      await fixture.whenStable();
      expect(text(fixture, '[data-testid=empty]')).toContain('There are no students in class 1');
      await click(fixture, '[data-testid=empty] button');
      expect(queryAll(fixture, '[data-testid=review-row]')).toHaveLength(1);
    });
  });

  it('finds students by name', async () => {
    await showAllClasses();
    const input = query<HTMLInputElement>(fixture, '[data-testid=student-search]')!;
    input.value = 'cle';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(queryAll(fixture, '[data-testid=review-row]').map((r) => r.querySelector('.table__name')!.textContent!.trim())).toEqual([
      'Cleo Lovelace',
    ]);
  });

  it('groups mixed classes under class headings', async () => {
    await showAllClasses();
    expect(queryAll(fixture, '[data-testid=class-heading]').map((h) => h.textContent!.replace(/\s+/g, ' ').trim())).toEqual([
      'Class 1 1 student',
      'Class 2 2 students',
    ]);
    await select('class-filter', '2');
    expect(queryAll(fixture, '[data-testid=class-heading]')).toHaveLength(0);
  });

  describe('with many students', () => {
    const many = Array.from({ length: REVIEW_PAGE_SIZE + 5 }, (_, i) =>
      row(`m${i}`, `S${String(i).padStart(2, '0')}`, 1, WeekStatus.Submitted),
    );

    beforeEach(async () => {
      await click(fixture, '[data-testid=week-prev]');
      http.expectOne((r) => r.url === ApiPath.ReviewWeeks).flush({ data: { season: TEST_SEASON, weekNumber: 1, weekCount: 2, rows: many } });
      await fixture.whenStable();
    });

    it('shows a few waiting weeks and a way into the rest', async () => {
      expect(queryAll(fixture, '[data-testid=waiting-week]')).toHaveLength(QUEUE_PREVIEW);
      expect(text(fixture, '#queue-title')).toBe(`${REVIEW_PAGE_SIZE + 5} weeks are waiting for you`);
      expect(query(fixture, '[data-testid=start-reviewing]')!.getAttribute('href')).toBe('/review/m0');
      await click(fixture, `[data-testid=status-chip-${WeekStatus.Submitted}]`);
      await click(fixture, `[data-testid=status-chip-${WeekStatus.Submitted}]`);
      await click(fixture, '[data-testid=show-all-waiting]');
      expect(query(fixture, `[data-testid=status-chip-${WeekStatus.Submitted}]`)!.getAttribute('aria-pressed')).toBe('true');
    });

    it('pages the list', async () => {
      expect(queryAll(fixture, '[data-testid=review-row]')).toHaveLength(REVIEW_PAGE_SIZE);
      await click(fixture, '[data-testid=page-next]');
      expect(queryAll(fixture, '[data-testid=review-row]')).toHaveLength(5);
    });
  });

  it('steps between weeks with the arrows, stopping at the newest week', async () => {
    expect(query<HTMLButtonElement>(fixture, '[data-testid=week-next]')!.disabled).toBe(true);
    await click(fixture, '[data-testid=week-prev]');
    const req = http.expectOne((r) => r.url === ApiPath.ReviewWeeks);
    expect(req.request.params.get(ApiQueryParam.WeekNumber)).toBe('1');
    req.flush({ data: { season: TEST_SEASON, weekNumber: 1, weekCount: 2, rows: [] } });
    await fixture.whenStable();
    expect(query<HTMLButtonElement>(fixture, '[data-testid=week-prev]')!.disabled).toBe(true);
    expect(query<HTMLButtonElement>(fixture, '[data-testid=week-next]')!.disabled).toBe(false);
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
