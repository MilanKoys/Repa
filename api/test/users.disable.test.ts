import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ApiErrorCode, ApiPath, ApiQueryParam, UserRole, buildApiPath, type ReviewWeekRow } from '@repa/shared';
import { DEFAULT_TODAY, TEST_PASSWORD, clearDatabase, createTestUser, startTestServer, type TestContext } from './helpers.js';
import { SeasonModel } from '../src/models/season.model.js';
import { UserModel } from '../src/models/user.model.js';

const userPath = (id: string) => buildApiPath(ApiPath.UserById, { id });

describe('disabled accounts', () => {
  let ctx: TestContext;
  let admin: Awaited<ReturnType<typeof createTestUser>>;

  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx.close(); });
  beforeEach(async () => {
    await clearDatabase();
    ctx.sentEmails.length = 0;
    admin = await createTestUser([UserRole.Admin], 'admin@test.local', 9);
  });

  const asAdmin = (path: string, method = 'GET', body?: unknown) =>
    ctx.request(path, { method, token: admin.token, ...(body === undefined ? {} : { body }) });
  const login = (email: string, password = TEST_PASSWORD) =>
    ctx.request(ApiPath.AuthLogin, { method: 'POST', body: { email, password } });

  it('new users are enabled and the flag is part of the user', async () => {
    const { user } = await createTestUser();
    const res = await asAdmin(userPath(user.id));
    assert.equal(res.body.data.disabled, false);
  });

  it('an admin can disable and re-enable an account', async () => {
    const { user } = await createTestUser();
    const off = await asAdmin(userPath(user.id), 'PATCH', { disabled: true });
    assert.equal(off.status, 200);
    assert.equal(off.body.data.disabled, true);

    const on = await asAdmin(userPath(user.id), 'PATCH', { disabled: false });
    assert.equal(on.body.data.disabled, false);
    assert.equal((await login(user.email)).status, 200);
  });

  it('a disabled user cannot sign in, but only learns why with the right password', async () => {
    const { user } = await createTestUser();
    await UserModel.updateOne({ _id: user._id }, { disabled: true });

    const right = await login(user.email);
    assert.equal(right.status, 403);
    assert.equal(right.body.error.code, ApiErrorCode.AccountDisabled);

    const wrong = await login(user.email, 'not the password');
    assert.equal(wrong.status, 401);
    assert.equal(wrong.body.error.code, ApiErrorCode.InvalidCredentials);
  });

  it('disabling ends the sessions the user already has', async () => {
    const { user, token } = await createTestUser();
    assert.equal((await ctx.request(ApiPath.AuthMe, { token })).status, 200);
    await asAdmin(userPath(user.id), 'PATCH', { disabled: true });
    const me = await ctx.request(ApiPath.AuthMe, { token });
    assert.equal(me.status, 401);
  });

  it('sends no reset link to a disabled account, with the same 202 answer', async () => {
    const { user } = await createTestUser();
    await UserModel.updateOne({ _id: user._id }, { disabled: true });
    const res = await ctx.request(ApiPath.AuthForgotPassword, { method: 'POST', body: { email: user.email } });
    assert.equal(res.status, 202);
    assert.equal(ctx.sentEmails.length, 0);
  });

  it('an admin cannot disable their own account', async () => {
    const res = await asAdmin(userPath(admin.user.id), 'PATCH', { disabled: true });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, ApiErrorCode.CannotDisableSelf);
    assert.equal((await UserModel.findById(admin.user.id))!.disabled, false);
  });

  it('leaves disabled students out of the review list', async () => {
    ctx.setToday(DEFAULT_TODAY);
    await SeasonModel.create({ name: '2026/27', startDate: '2026-09-14', active: true });
    const active = await createTestUser([UserRole.User], 'active@test.local');
    const gone = await createTestUser([UserRole.User], 'gone@test.local');
    await UserModel.updateOne({ _id: gone.user._id }, { disabled: true });

    const res = await asAdmin(`${ApiPath.ReviewWeeks}?${ApiQueryParam.WeekNumber}=1`);
    const ids = res.body.data.rows.map((row: ReviewWeekRow) => row.student.id);
    assert.deepEqual(ids, [active.user.id]);
  });
});
