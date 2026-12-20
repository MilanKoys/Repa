import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ApiPath, WeekStatus, buildApiPath, type ReviewWeekDetail } from '@repa/shared';
import { testReviewWeek } from '../../../testing/attendance-fixtures';
import { TEST_ADMIN, storeSession } from '../../../testing/auth-fixtures';
import { click, query, settle, submitForm, text, typeInto } from '../../../testing/dom';
import { authInterceptor } from '../../core/auth/auth.interceptor';
import { ReviewFilters } from './review-list.page';
import { ReviewWeekPage } from './review-week.page';

const ID = 'week-1';
const review = { comment: null, reviewedAt: '2026-09-19T09:00:00.000Z', reviewerName: 'Grace Hopper' };

describe('ReviewWeekPage', () => {
  let fixture: ComponentFixture<ReviewWeekPage>;
  let http: HttpTestingController;

  async function setup(week: ReviewWeekDetail): Promise<void> {
    localStorage.clear();
    storeSession({ user: TEST_ADMIN });
    TestBed.configureTestingModule({
      imports: [ReviewWeekPage],
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ReviewWeekPage);
    fixture.componentRef.setInput('id', ID);
    await fixture.whenStable();
    http.expectOne(buildApiPath(ApiPath.ReviewWeek, { id: ID })).flush({ data: week });
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('shows the student, week and entries', async () => {
    await setup(testReviewWeek());
    expect(text(fixture, 'h1')).toContain('Ada Lovelace');
    expect(text(fixture, 'h1 app-week-status-badge')).toBe('Submitted');
    expect(text(fixture, '.page__subtitle')).toContain('Week 1');
    expect(text(fixture, 'app-week-entries')).toContain('ETC');
    expect(query(fixture, '[data-testid=approve]')).not.toBeNull();
  });

  it('approves a submitted week', async () => {
    await setup(testReviewWeek());
    await click(fixture, '[data-testid=approve]');
    http
      .expectOne(buildApiPath(ApiPath.ReviewWeekApprove, { id: ID }))
      .flush({ data: testReviewWeek({ status: WeekStatus.Approved, review }) });
    await settle(fixture);
    expect(text(fixture, 'app-week-status-badge')).toBe('Approved');
    expect(query(fixture, '[data-testid=approve]')).toBeNull();
    expect(text(fixture, '[data-testid=send-back]')).toContain('Reopen');
  });

  it('requires a comment to send a week back', async () => {
    await setup(testReviewWeek());
    await click(fixture, '[data-testid=send-back]');
    await submitForm(fixture);
    await settle(fixture);
    expect(text(fixture, '#return-comment-error')).toBe('Tell the student what to fix');
    http.expectNone(buildApiPath(ApiPath.ReviewWeekReturn, { id: ID }));
  });

  it('sends a week back with the comment', async () => {
    await setup(testReviewWeek());
    await click(fixture, '[data-testid=send-back]');
    await typeInto(fixture, '#return-comment', 'Wednesday is missing');
    await submitForm(fixture);
    const req = http.expectOne(buildApiPath(ApiPath.ReviewWeekReturn, { id: ID }));
    expect(req.request.body).toEqual({ comment: 'Wednesday is missing' });
    req.flush({ data: testReviewWeek({ status: WeekStatus.Returned, review: { ...review, comment: 'Wednesday is missing' } }) });
    await settle(fixture);
    expect(text(fixture, 'app-week-status-badge')).toBe('Sent back');
    expect(text(fixture, '[data-testid=last-review]')).toContain('Wednesday is missing');
    expect(query(fixture, '[data-testid=send-back-form]')).toBeNull();
  });

  it('offers the next waiting week after approving', async () => {
    await setup(testReviewWeek());
    const queueRow = (id: string, firstName: string, status: WeekStatus) => ({
      ...testReviewWeek({ id, status }),
      student: { ...testReviewWeek().student, firstName },
    });
    TestBed.inject(ReviewFilters).queue.set([
      queueRow(ID, 'Ada', WeekStatus.Submitted),
      queueRow('week-2', 'Bob', WeekStatus.Approved),
      queueRow('week-3', 'Cleo', WeekStatus.Submitted),
    ]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await fixture.whenStable();
    expect(query(fixture, '[data-testid=next-waiting]')).toBeNull();

    await click(fixture, '[data-testid=approve]');
    http
      .expectOne(buildApiPath(ApiPath.ReviewWeekApprove, { id: ID }))
      .flush({ data: testReviewWeek({ status: WeekStatus.Approved, review }) });
    await settle(fixture);
    expect(text(fixture, '[data-testid=next-waiting]')).toContain('Cleo');
    await click(fixture, '[data-testid=next-waiting]');
    expect(navigate).toHaveBeenCalledWith('/review/week-3');
  });

  it('offers no actions on a draft', async () => {
    await setup(testReviewWeek({ status: WeekStatus.Draft }));
    expect(query(fixture, '[data-testid=approve]')).toBeNull();
    expect(query(fixture, '[data-testid=send-back]')).toBeNull();
  });
});
