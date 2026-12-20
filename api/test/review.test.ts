import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import {
  ApiErrorCode,
  ApiPath,
  ApiQueryParam,
  UserRole,
  WeekStatus,
  buildApiPath,
  type ReviewWeekRow,
} from '@repa/shared';
import { clearDatabase, createTestUser, startTestServer, type TestContext } from './helpers.js';
import { SeasonModel } from '../src/models/season.model.js';

const SEASON_START = '2026-09-14';
const entriesPath = (n: number) => buildApiPath(ApiPath.AttendanceWeekEntries, { weekNumber: String(n) });
const submitPath = (n: number) => buildApiPath(ApiPath.AttendanceWeekSubmit, { weekNumber: String(n) });
const reviewPath = (id: string) => buildApiPath(ApiPath.ReviewWeek, { id });
const approvePath = (id: string) => buildApiPath(ApiPath.ReviewWeekApprove, { id });
const returnPath = (id: string) => buildApiPath(ApiPath.ReviewWeekReturn, { id });
const entry = { subject: 'ETC', description: 'Soldering', minutes: 45 };

describe('admin review', () => {
  let ctx: TestContext;
  let admin: Awaited<ReturnType<typeof createTestUser>>;
  let alice: Awaited<ReturnType<typeof createTestUser>>;
  let bob: Awaited<ReturnType<typeof createTestUser>>;

  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx.close(); });
  beforeEach(async () => {
    await clearDatabase();
    ctx.setToday('2026-09-23'); // week 2
    admin = await createTestUser([UserRole.Admin], 'admin@test.local', 9);
    alice = await createTestUser([UserRole.User], 'alice@test.local', 1);
    bob = await createTestUser([UserRole.User], 'bob@test.local', 2);
    await SeasonModel.create({ name: '2026/27', startDate: SEASON_START, active: true });
  });

  const as = (token: string) => (path: string, method = 'GET', body?: unknown) =>
    ctx.request(path, { method, token, ...(body === undefined ? {} : { body }) });
  const asAdmin = (path: string, method = 'GET', body?: unknown) => as(admin.token)(path, method, body);

  /** Alice fills in and submits week 1; returns the week id. */
  async function aliceSubmitsWeek1(): Promise<string> {
    await as(alice.token)(entriesPath(1), 'PUT', { entries: [entry] });
    const res = await as(alice.token)(submitPath(1), 'POST');
    return res.body.data.id as string;
  }

  describe('GET /api/review/weeks', () => {
    it('defaults to the current week and lists every student, started or not', async () => {
      const res = await asAdmin(ApiPath.ReviewWeeks);
      assert.equal(res.status, 200);
      assert.equal(res.body.data.weekNumber, 2);
      assert.equal(res.body.data.weekCount, 2);
      assert.deepEqual(
        res.body.data.rows.map((r: ReviewWeekRow) => [r.student.email, r.status, r.id]),
        [['alice@test.local', WeekStatus.NotStarted, null], ['bob@test.local', WeekStatus.NotStarted, null]],
      );
    });

    it('shows statuses and totals for a chosen week', async () => {
      await aliceSubmitsWeek1();
      await as(bob.token)(entriesPath(1), 'PUT', { entries: [entry, entry] });
      const res = await asAdmin(`${ApiPath.ReviewWeeks}?${ApiQueryParam.WeekNumber}=1`);
      const rows: ReviewWeekRow[] = res.body.data.rows;
      assert.deepEqual(rows.map((r) => [r.student.firstName, r.status, r.totalMinutes]), [
        ['Test', WeekStatus.Submitted, 45],
        ['Test', WeekStatus.Draft, 90],
      ]);
      assert.ok(rows[0]!.submittedAt);
    });

    it('filters by class and status', async () => {
      await aliceSubmitsWeek1();
      const byClass = await asAdmin(`${ApiPath.ReviewWeeks}?${ApiQueryParam.WeekNumber}=1&${ApiQueryParam.Class}=2`);
      assert.deepEqual(byClass.body.data.rows.map((r: ReviewWeekRow) => r.student.email), ['bob@test.local']);

      const byStatus = await asAdmin(`${ApiPath.ReviewWeeks}?${ApiQueryParam.WeekNumber}=1&${ApiQueryParam.Status}=${WeekStatus.Submitted}`);
      assert.deepEqual(byStatus.body.data.rows.map((r: ReviewWeekRow) => r.student.email), ['alice@test.local']);

      const notStarted = await asAdmin(`${ApiPath.ReviewWeeks}?${ApiQueryParam.WeekNumber}=1&${ApiQueryParam.Status}=${WeekStatus.NotStarted}`);
      assert.deepEqual(notStarted.body.data.rows.map((r: ReviewWeekRow) => r.student.email), ['bob@test.local']);
    });

    it('excludes admins who are not students', async () => {
      const res = await asAdmin(ApiPath.ReviewWeeks);
      assert.equal(res.body.data.rows.some((r: ReviewWeekRow) => r.student.email === 'admin@test.local'), false);
    });

    it('returns 404 for a week that has not unlocked', async () => {
      assert.equal((await asAdmin(`${ApiPath.ReviewWeeks}?${ApiQueryParam.WeekNumber}=3`)).status, 404);
    });

    it('returns no rows before the season starts', async () => {
      ctx.setToday('2026-09-01');
      const res = await asAdmin(ApiPath.ReviewWeeks);
      assert.equal(res.body.data.weekNumber, null);
      assert.deepEqual(res.body.data.rows, []);
    });

    it('is admin only', async () => {
      assert.equal((await as(alice.token)(ApiPath.ReviewWeeks)).status, 403);
    });
  });

  describe('a student week', () => {
    it('opens with the student, season and entries', async () => {
      const id = await aliceSubmitsWeek1();
      const res = await asAdmin(reviewPath(id));
      assert.equal(res.status, 200);
      assert.equal(res.body.data.student.email, 'alice@test.local');
      assert.equal(res.body.data.seasonName, '2026/27');
      assert.equal(res.body.data.entries[0].subject, 'ETC');
    });

    it('returns 404 for unknown ids', async () => {
      assert.equal((await asAdmin(reviewPath(new Types.ObjectId().toString()))).status, 404);
      assert.equal((await asAdmin(reviewPath('nope'))).status, 404);
    });
  });

  describe('approving', () => {
    it('approves a submitted week, locking it for the student', async () => {
      const id = await aliceSubmitsWeek1();
      const res = await asAdmin(approvePath(id), 'POST');
      assert.equal(res.status, 200);
      assert.equal(res.body.data.status, WeekStatus.Approved);
      assert.equal(res.body.data.review.reviewerName, 'Test Admin');
      assert.equal(res.body.data.review.comment, null);

      const edit = await as(alice.token)(entriesPath(1), 'PUT', { entries: [] });
      assert.equal(edit.status, 409);
      assert.equal(edit.body.error.code, ApiErrorCode.WeekLocked);
    });

    it('only approves submitted weeks', async () => {
      await as(alice.token)(entriesPath(1), 'PUT', { entries: [entry] });
      const draft = await asAdmin(`${ApiPath.ReviewWeeks}?${ApiQueryParam.WeekNumber}=1`);
      const draftId = draft.body.data.rows[0].id;
      const res = await asAdmin(approvePath(draftId), 'POST');
      assert.equal(res.status, 409);
      assert.equal(res.body.error.code, ApiErrorCode.InvalidWeekStatus);
    });

    it('is admin only', async () => {
      const id = await aliceSubmitsWeek1();
      assert.equal((await as(alice.token)(approvePath(id), 'POST')).status, 403);
    });
  });

  describe('sending back', () => {
    it('returns a week with a comment; the student can fix and resubmit it', async () => {
      const id = await aliceSubmitsWeek1();
      const res = await asAdmin(returnPath(id), 'POST', { comment: ' Wednesday is missing ' });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.status, WeekStatus.Returned);
      assert.equal(res.body.data.review.comment, 'Wednesday is missing');

      const studentView = await as(alice.token)(buildApiPath(ApiPath.AttendanceWeek, { weekNumber: '1' }));
      assert.equal(studentView.body.data.status, WeekStatus.Returned);
      assert.equal(studentView.body.data.editable, true);
      assert.equal(studentView.body.data.review.comment, 'Wednesday is missing');

      const fixed = await as(alice.token)(entriesPath(1), 'PUT', {
        entries: [entry, { ...entry, subject: 'ZWL' }],
      });
      assert.equal(fixed.body.data.status, WeekStatus.Returned, 'stays returned until resubmitted');
      const resubmitted = await as(alice.token)(submitPath(1), 'POST');
      assert.equal(resubmitted.body.data.status, WeekStatus.Submitted);
      assert.equal((await asAdmin(approvePath(id), 'POST')).body.data.status, WeekStatus.Approved);
    });

    it('can reopen an approved week', async () => {
      const id = await aliceSubmitsWeek1();
      await asAdmin(approvePath(id), 'POST');
      const res = await asAdmin(returnPath(id), 'POST', { comment: 'Reopened: wrong hours on Monday' });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.status, WeekStatus.Returned);
    });

    it('requires a comment', async () => {
      const id = await aliceSubmitsWeek1();
      const res = await asAdmin(returnPath(id), 'POST', { comment: '   ' });
      assert.equal(res.status, 400);
      assert.equal(res.body.error.details[0].path, 'comment');
    });

    it('cannot send back a draft', async () => {
      await as(alice.token)(entriesPath(1), 'PUT', { entries: [entry] });
      const list = await asAdmin(`${ApiPath.ReviewWeeks}?${ApiQueryParam.WeekNumber}=1`);
      const res = await asAdmin(returnPath(list.body.data.rows[0].id), 'POST', { comment: 'x' });
      assert.equal(res.status, 409);
    });
  });

  it('deleting a student removes their attendance', async () => {
    const id = await aliceSubmitsWeek1();
    await asAdmin(buildApiPath(ApiPath.UserById, { id: alice.user.id }), 'DELETE');
    assert.equal((await asAdmin(reviewPath(id))).status, 404);
  });
});
