import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { ApiErrorCode, ApiPath, UserRole, buildApiPath, type Season } from '@repa/shared';
import { clearDatabase, createTestUser, startTestServer, type TestContext } from './helpers.js';
import { AttendanceWeekModel } from '../src/models/attendance-week.model.js';
import { SeasonModel } from '../src/models/season.model.js';

const seasonPath = (id: string) => buildApiPath(ApiPath.SeasonById, { id });
const activatePath = (id: string) => buildApiPath(ApiPath.SeasonActivate, { id });

describe('seasons', () => {
  let ctx: TestContext;
  let adminToken: string;

  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx.close(); });
  beforeEach(async () => {
    await clearDatabase();
    ({ token: adminToken } = await createTestUser([UserRole.Admin]));
  });

  const asAdmin = (path: string, method = 'GET', body?: unknown) =>
    ctx.request(path, { method, token: adminToken, ...(body === undefined ? {} : { body }) });
  const create = (body: unknown) => asAdmin(ApiPath.Seasons, 'POST', body);

  describe('POST /api/seasons', () => {
    it('starts the season on the Monday of the chosen week', async () => {
      const res = await create({ name: '2026/27', startDate: '2026-09-17' }); // a Thursday
      assert.equal(res.status, 201);
      assert.equal(res.body.data.startDate, '2026-09-14');
      assert.equal(res.body.data.endDate, null);
    });

    it('makes the first season active automatically', async () => {
      const first = await create({ name: 'A', startDate: '2026-09-14' });
      const second = await create({ name: 'B', startDate: '2027-09-13' });
      assert.equal(first.body.data.active, true);
      assert.equal(second.body.data.active, false);
    });

    it('active: true takes over from the previous active season', async () => {
      const first = await create({ name: 'A', startDate: '2026-09-14' });
      await create({ name: 'B', startDate: '2027-09-13', active: true });
      const seasons = await asAdmin(ApiPath.Seasons);
      const active = seasons.body.data.filter((s: Season) => s.active);
      assert.deepEqual(active.map((s: Season) => s.name), ['B']);
      assert.equal((await SeasonModel.findById(first.body.data.id))!.active, false);
    });

    const invalid: Array<[string, unknown, string]> = [
      ['missing name', { startDate: '2026-09-14' }, 'name'],
      ['invalid start date', { name: 'A', startDate: '2026-02-30' }, 'startDate'],
      ['end before start', { name: 'A', startDate: '2026-09-14', endDate: '2026-09-01' }, 'endDate'],
      ['unknown field', { name: 'A', startDate: '2026-09-14', weeks: 40 }, ''],
    ];
    for (const [name, body, path] of invalid) {
      it(`rejects ${name} (400)`, async () => {
        const res = await create(body);
        assert.equal(res.status, 400);
        assert.ok(res.body.error.details.some((d: { path: string }) => d.path === path), JSON.stringify(res.body));
      });
    }

    it('is admin only', async () => {
      const { token } = await createTestUser();
      const res = await ctx.request(ApiPath.Seasons, { method: 'POST', token, body: { name: 'A', startDate: '2026-09-14' } });
      assert.equal(res.status, 403);
    });
  });

  describe('GET /api/seasons and /api/seasons/active', () => {
    it('lists seasons newest first (admin)', async () => {
      await create({ name: 'Old', startDate: '2025-09-15' });
      await create({ name: 'New', startDate: '2026-09-14' });
      const res = await asAdmin(ApiPath.Seasons);
      assert.deepEqual(res.body.data.map((s: Season) => s.name), ['New', 'Old']);
    });

    it('lets any signed-in user read the active season', async () => {
      await create({ name: 'Now', startDate: '2026-09-14' });
      const { token } = await createTestUser();
      const res = await ctx.request(ApiPath.SeasonActive, { token });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.name, 'Now');
    });

    it('returns NO_ACTIVE_SEASON when there is none', async () => {
      const res = await asAdmin(ApiPath.SeasonActive);
      assert.equal(res.status, 404);
      assert.equal(res.body.error.code, ApiErrorCode.NoActiveSeason);
    });

    it('hides the season list from students', async () => {
      const { token } = await createTestUser();
      assert.equal((await ctx.request(ApiPath.Seasons, { token })).status, 403);
    });
  });

  describe('PATCH /api/seasons/:id', () => {
    it('renames and moves the start to its Monday', async () => {
      const { body } = await create({ name: 'A', startDate: '2026-09-14' });
      const res = await asAdmin(seasonPath(body.data.id), 'PATCH', { name: 'B', startDate: '2026-09-25' });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.name, 'B');
      assert.equal(res.body.data.startDate, '2026-09-21');
    });

    it('sets and clears the end date', async () => {
      const { body } = await create({ name: 'A', startDate: '2026-09-14' });
      assert.equal((await asAdmin(seasonPath(body.data.id), 'PATCH', { endDate: '2027-06-30' })).body.data.endDate, '2027-06-30');
      assert.equal((await asAdmin(seasonPath(body.data.id), 'PATCH', { endDate: null })).body.data.endDate, null);
    });

    it('rejects an end date before the existing start', async () => {
      const { body } = await create({ name: 'A', startDate: '2026-09-14' });
      const res = await asAdmin(seasonPath(body.data.id), 'PATCH', { endDate: '2026-01-01' });
      assert.equal(res.status, 400);
    });

    it('refuses to move the start once attendance exists', async () => {
      const { body } = await create({ name: 'A', startDate: '2026-09-14' });
      const { user } = await createTestUser();
      await AttendanceWeekModel.create({ seasonId: body.data.id, userId: user._id, weekNumber: 1 });
      const res = await asAdmin(seasonPath(body.data.id), 'PATCH', { startDate: '2026-09-21' });
      assert.equal(res.status, 409);
      assert.equal(res.body.error.code, ApiErrorCode.SeasonInUse);
      // Other fields can still change.
      assert.equal((await asAdmin(seasonPath(body.data.id), 'PATCH', { name: 'Renamed' })).status, 200);
    });
  });

  describe('POST /api/seasons/:id/activate', () => {
    it('switches the active season', async () => {
      const a = await create({ name: 'A', startDate: '2026-09-14' });
      const b = await create({ name: 'B', startDate: '2027-09-13' });
      const res = await asAdmin(activatePath(b.body.data.id), 'POST');
      assert.equal(res.status, 200);
      assert.equal(res.body.data.active, true);
      assert.equal((await SeasonModel.findById(a.body.data.id))!.active, false);
      assert.equal(await SeasonModel.countDocuments({ active: true }), 1);
    });

    it('returns 404 for an unknown season', async () => {
      assert.equal((await asAdmin(activatePath(new Types.ObjectId().toString()), 'POST')).status, 404);
    });
  });

  describe('DELETE /api/seasons/:id', () => {
    it('deletes an unused inactive season', async () => {
      await create({ name: 'A', startDate: '2026-09-14' });
      const b = await create({ name: 'B', startDate: '2027-09-13' });
      assert.equal((await asAdmin(seasonPath(b.body.data.id), 'DELETE')).status, 204);
      assert.equal(await SeasonModel.countDocuments(), 1);
    });

    it('refuses to delete the active season', async () => {
      const a = await create({ name: 'A', startDate: '2026-09-14' });
      const res = await asAdmin(seasonPath(a.body.data.id), 'DELETE');
      assert.equal(res.status, 409);
      assert.equal(res.body.error.code, ApiErrorCode.SeasonInUse);
    });

    it('refuses to delete a season with attendance', async () => {
      await create({ name: 'A', startDate: '2026-09-14' });
      const b = await create({ name: 'B', startDate: '2025-09-15' });
      const { user } = await createTestUser();
      await AttendanceWeekModel.create({ seasonId: b.body.data.id, userId: user._id, weekNumber: 1 });
      assert.equal((await asAdmin(seasonPath(b.body.data.id), 'DELETE')).status, 409);
    });
  });
});
