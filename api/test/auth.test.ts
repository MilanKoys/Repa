import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { ApiErrorCode, ApiPath, UserRole } from '@repa/shared';
import { TEST_CLASS, TEST_PASSWORD, clearDatabase, createTestUser, startTestServer, type TestContext } from './helpers.js';
import { UserModel } from '../src/models/user.model.js';

// Exercised through POST /api/users, which requires authenticate + requireRole(UserRole.Admin).
const PATH = ApiPath.Users;
const validBody = { email: 'new@test.local', password: TEST_PASSWORD, firstName: 'New', lastName: 'User', class: TEST_CLASS };
const secret = () => process.env.JWT_SECRET!;

describe('auth middleware', () => {
  let ctx: TestContext;
  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx.close(); });
  beforeEach(clearDatabase);

  const post = (token?: string) =>
    ctx.request(PATH, { method: 'POST', body: validBody, ...(token ? { token } : {}) });

  it('rejects a request without a token (401)', async () => {
    const res = await post();
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, ApiErrorCode.Unauthorized);
  });

  it('rejects a non-Bearer authorization header (401)', async () => {
    const res = await ctx.request(PATH, {
      method: 'POST', body: validBody, headers: { Authorization: 'Basic abc' },
    });
    assert.equal(res.status, 401);
  });

  it('rejects a garbage token (401)', async () => {
    assert.equal((await post('not-a-jwt')).status, 401);
  });

  it('rejects a token signed with another secret (401)', async () => {
    const { user } = await createTestUser([UserRole.Admin]);
    const token = jwt.sign({}, 'some-other-secret-that-is-long-enough!!', { subject: user.id });
    assert.equal((await post(token)).status, 401);
  });

  it('rejects an expired token (401)', async () => {
    const { user } = await createTestUser([UserRole.Admin]);
    const token = jwt.sign({ exp: Math.floor(Date.now() / 1000) - 60 }, secret(), { subject: user.id });
    const res = await post(token);
    assert.equal(res.status, 401);
    assert.match(res.body.error.message, /expired/i);
  });

  it('rejects an unsigned token with alg "none" (401)', async () => {
    const { user } = await createTestUser([UserRole.Admin]);
    const token = jwt.sign({}, '', { algorithm: 'none', subject: user.id });
    assert.equal((await post(token)).status, 401);
  });

  it('rejects a token whose subject is not an ObjectId (401)', async () => {
    const token = jwt.sign({}, secret(), { subject: 'not-an-id' });
    assert.equal((await post(token)).status, 401);
  });

  it('rejects a token for a user that no longer exists (401)', async () => {
    const token = jwt.sign({}, secret(), { subject: new Types.ObjectId().toString() });
    const res = await post(token);
    assert.equal(res.status, 401);
    assert.match(res.body.error.message, /no longer exists/i);
  });

  it('forbids a user without the admin role (403)', async () => {
    const { token } = await createTestUser([UserRole.User]);
    const res = await post(token);
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, ApiErrorCode.Forbidden);
  });

  it('reads roles from the DB, so a demoted admin is forbidden immediately', async () => {
    const { user, token } = await createTestUser([UserRole.Admin]);
    await UserModel.updateOne({ _id: user._id }, { roles: [UserRole.User] });
    assert.equal((await post(token)).status, 403);
  });

  it('checks auth before validating the body', async () => {
    const res = await ctx.request(PATH, { method: 'POST', body: { nonsense: true } });
    assert.equal(res.status, 401);
  });
});
