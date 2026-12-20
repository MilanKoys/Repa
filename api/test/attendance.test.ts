import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiErrorCode,
  ApiPath,
  ApiQueryParam,
  UserRole,
  WeekStatus,
  buildApiPath,
  type WeekSummary,
} from '@repa/shared';
import { clearDatabase, createTestUser, startTestServer, type TestContext } from './helpers.js';
import { AttendanceWeekModel } from '../src/models/attendance-week.model.js';
import { SeasonModel } from '../src/models/season.model.js';

/** Season starts Monday 2026-09-14; DEFAULT_TODAY (Wed 2026-09-16) is in week 1. */
const SEASON_START = '2026-09-14';
const WEEK1_MON = '2026-09-14';

const weekPath = (n: number) => buildApiPath(ApiPath.AttendanceWeek, { weekNumber: String(n) });
const entriesPath = (n: number) => buildApiPath(ApiPath.AttendanceWeekEntries, { weekNumber: String(n) });
const submitPath = (n: number) => buildApiPath(ApiPath.AttendanceWeekSubmit, { weekNumber: String(n) });

const entry = (overrides: Record<string, unknown> = {}) => ({
  subject: 'ETC',
  description: 'Soldering practice',
  minutes: 45,
  ...overrides,
});

describe('student attendance', () => {
  let ctx: TestContext;
  let student: Awaited<ReturnType<typeof createTestUser>>;
  let seasonId: string;

  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx.close(); });
  beforeEach(async () => {
    await clearDatabase();
    ctx.setToday('2026-09-16');
    student = await createTestUser([UserRole.User]);
    seasonId = (await SeasonModel.create({ name: '2026/27', startDate: SEASON_START, active: true })).id as string;
  });

  const as = (token: string) => (path: string, method = 'GET', body?: unknown) =>
    ctx.request(path, { method, token, ...(body === undefined ? {} : { body }) });
  const asStudent = (path: string, method = 'GET', body?: unknown) => as(student.token)(path, method, body);
  const save = (n: number, entries: unknown[]) => asStudent(entriesPath(n), 'PUT', { entries });

  describe('which weeks are open', () => {
    it('lists weeks from the season start to the current week, newest first', async () => {
      ctx.setToday('2026-09-30'); // Wednesday of week 3
      const res = await asStudent(ApiPath.AttendanceWeeks);
      assert.equal(res.status, 200);
      assert.equal(res.body.data.season.name, '2026/27');
      assert.deepEqual(
        res.body.data.weeks.map((w: WeekSummary) => [w.weekNumber, w.startDate, w.endDate, w.status]),
        [
          [3, '2026-09-28', '2026-10-02', WeekStatus.NotStarted],
          [2, '2026-09-21', '2026-09-25', WeekStatus.NotStarted],
          [1, '2026-09-14', '2026-09-18', WeekStatus.NotStarted],
        ],
      );
    });

    it('unlocks the next week on its Monday', async () => {
      ctx.setToday('2026-09-20'); // Sunday
      assert.equal((await asStudent(ApiPath.AttendanceWeeks)).body.data.weeks.length, 1);
      ctx.setToday('2026-09-21'); // Monday
      assert.equal((await asStudent(ApiPath.AttendanceWeeks)).body.data.weeks.length, 2);
    });

    it('lists nothing before the season starts', async () => {
      ctx.setToday('2026-09-01');
      assert.deepEqual((await asStudent(ApiPath.AttendanceWeeks)).body.data.weeks, []);
    });

    it('explains when no season is active', async () => {
      await SeasonModel.deleteMany({});
      const res = await asStudent(ApiPath.AttendanceWeeks);
      assert.equal(res.status, 404);
      assert.equal(res.body.error.code, ApiErrorCode.NoActiveSeason);
    });

    it('returns an empty, editable week that has not been started', async () => {
      const res = await asStudent(weekPath(1));
      assert.equal(res.status, 200);
      assert.equal(res.body.data.status, WeekStatus.NotStarted);
      assert.equal(res.body.data.id, null);
      assert.deepEqual(res.body.data.entries, []);
      assert.equal(res.body.data.editable, true);
    });

    it('returns 404 for a week that has not unlocked yet', async () => {
      assert.equal((await asStudent(weekPath(2))).status, 404);
      assert.equal((await asStudent(weekPath(0))).status, 404);
      assert.equal((await asStudent(buildApiPath(ApiPath.AttendanceWeek, { weekNumber: 'abc' }))).status, 404);
    });

    it('is only for students (user role)', async () => {
      const { token } = await createTestUser([UserRole.Admin]);
      assert.equal((await as(token)(ApiPath.AttendanceWeeks)).status, 403);
      assert.equal((await ctx.request(ApiPath.AttendanceWeeks)).status, 401);
    });
  });

  describe('saving entries', () => {
    it('saves a draft with entries, in the order written, with totals', async () => {
      const res = await save(1, [
        entry({ subject: 'ZWL', minutes: 90 }),
        entry({ subject: ' ETC ', description: ' Soldering ' }),
      ]);
      assert.equal(res.status, 200);
      assert.equal(res.body.data.status, WeekStatus.Draft);
      assert.equal(res.body.data.entryCount, 2);
      assert.equal(res.body.data.totalMinutes, 135);
      assert.deepEqual(
        res.body.data.entries.map((e: { subject: string; description: string }) => [e.subject, e.description]),
        [['ZWL', 'Soldering practice'], ['ETC', 'Soldering']],
      );
      assert.ok(res.body.data.entries[0].id);
    });

    it('replaces all entries on each save', async () => {
      await save(1, [entry(), entry({ subject: 'ZWL' })]);
      const res = await save(1, [entry({ subject: 'SJL' })]);
      assert.deepEqual(res.body.data.entries.map((e: { subject: string }) => e.subject), ['SJL']);
      assert.equal(await AttendanceWeekModel.countDocuments(), 1);
    });

    it('allows many entries in one week', async () => {
      const res = await save(1, Array.from({ length: 12 }, (_, i) => entry({ subject: `S${i}` })));
      assert.equal(res.status, 200);
      assert.equal(res.body.data.entryCount, 12);
    });

    it('allows saving an empty week (clearing a draft)', async () => {
      await save(1, [entry()]);
      const res = await save(1, []);
      assert.equal(res.status, 200);
      assert.equal(res.body.data.entryCount, 0);
    });

    it('rejects entries that still carry a day (entries belong to the week)', async () => {
      const res = await save(1, [entry({ date: WEEK1_MON })]);
      assert.equal(res.status, 400);
    });

    const invalid: Array<[string, Record<string, unknown>, string]> = [
      ['missing subject', { subject: '' }, 'entries.0.subject'],
      ['long subject', { subject: 'X'.repeat(21) }, 'entries.0.subject'],
      ['missing description', { description: '  ' }, 'entries.0.description'],
      ['zero minutes', { minutes: 0 }, 'entries.0.minutes'],
      ['fractional minutes', { minutes: 1.5 }, 'entries.0.minutes'],
      ['more than a day', { minutes: 1441 }, 'entries.0.minutes'],
      ['unknown field', { approved: true }, 'entries.0'],
    ];
    for (const [name, override, path] of invalid) {
      it(`rejects ${name} (400)`, async () => {
        const res = await save(1, [entry(override)]);
        assert.equal(res.status, 400);
        assert.ok(res.body.error.details.some((d: { path: string }) => d.path === path), JSON.stringify(res.body));
      });
    }

    it('refuses weeks that have not started', async () => {
      const res = await save(2, [entry()]);
      assert.equal(res.status, 409);
      assert.equal(res.body.error.code, ApiErrorCode.WeekNotUnlocked);
    });

    it('can still fill in an earlier week', async () => {
      ctx.setToday('2026-10-14'); // week 5
      assert.equal((await save(1, [entry()])).status, 200);
    });

    it('only writes to the active season', async () => {
      await SeasonModel.updateMany({}, { active: false });
      const res = await save(1, [entry()]);
      assert.equal(res.status, 404);
      assert.equal(res.body.error.code, ApiErrorCode.NoActiveSeason);
    });

    it('keeps students\' weeks separate', async () => {
      const other = await createTestUser([UserRole.User]);
      await save(1, [entry()]);
      const res = await as(other.token)(weekPath(1));
      assert.equal(res.body.data.status, WeekStatus.NotStarted);
    });
  });

  describe('submitting', () => {
    it('submits a draft, which makes it read-only', async () => {
      await save(1, [entry()]);
      const res = await asStudent(submitPath(1), 'POST');
      assert.equal(res.status, 200);
      assert.equal(res.body.data.status, WeekStatus.Submitted);
      assert.ok(res.body.data.submittedAt);
      assert.equal(res.body.data.editable, false);

      const edit = await save(1, [entry({ subject: 'CHANGED' })]);
      assert.equal(edit.status, 409);
      assert.equal(edit.body.error.code, ApiErrorCode.WeekLocked);
    });

    it('requires at least one entry', async () => {
      assert.equal((await asStudent(submitPath(1), 'POST')).status, 400);
      await save(1, []);
      assert.equal((await asStudent(submitPath(1), 'POST')).status, 400);
    });

    it('cannot submit twice', async () => {
      await save(1, [entry()]);
      await asStudent(submitPath(1), 'POST');
      const res = await asStudent(submitPath(1), 'POST');
      assert.equal(res.status, 409);
      assert.equal(res.body.error.code, ApiErrorCode.InvalidWeekStatus);
    });

    it('shows the submitted status in the week list', async () => {
      await save(1, [entry({ minutes: 60 })]);
      await asStudent(submitPath(1), 'POST');
      const [week] = (await asStudent(ApiPath.AttendanceWeeks)).body.data.weeks;
      assert.equal(week.status, WeekStatus.Submitted);
      assert.equal(week.totalMinutes, 60);
    });
  });

  describe('past seasons', () => {
    it('can be viewed but not edited', async () => {
      await save(1, [entry()]);
      await SeasonModel.updateMany({}, { active: false });
      await SeasonModel.create({ name: 'Next', startDate: '2027-09-13', active: true });

      const query = `?${ApiQueryParam.SeasonId}=${seasonId}`;
      const list = await asStudent(`${ApiPath.AttendanceWeeks}${query}`);
      assert.equal(list.status, 200);
      assert.equal(list.body.data.season.name, '2026/27');

      const week = await asStudent(`${weekPath(1)}${query}`);
      assert.equal(week.body.data.entryCount, 1);
      assert.equal(week.body.data.editable, false);
    });
  });
});
