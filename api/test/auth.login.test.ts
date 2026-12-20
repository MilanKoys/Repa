import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { ApiErrorCode, ApiPath, TokenType, UserRole, type LoginResponse } from '@repa/shared';
import { TEST_CLASS, TEST_PASSWORD, clearDatabase, createTestUser, startTestServer, type TestContext } from './helpers.js';
import { UserModel } from '../src/models/user.model.js';

describe('auth endpoints', () => {
  let ctx: TestContext;
  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx.close(); });
  beforeEach(clearDatabase);

  const login = (body: unknown) => ctx.request(ApiPath.AuthLogin, { method: 'POST', body });

  describe('POST /api/auth/login', () => {
    it('returns an access token and the user for valid credentials', async () => {
      const { user } = await createTestUser([UserRole.Admin]);
      const res = await login({ email: user.email, password: TEST_PASSWORD });

      assert.equal(res.status, 200);
      const data: LoginResponse = res.body.data;
      assert.equal(data.tokenType, TokenType.Bearer);
      assert.equal(data.expiresIn, 3600); // JWT_EXPIRES_IN=1h in test/setup.ts
      assert.equal(data.user.id, user.id);
      assert.deepEqual(data.user.roles, [UserRole.Admin]);
      assert.equal('passwordHash' in data.user, false);

      const payload = jwt.verify(data.accessToken, process.env.JWT_SECRET!) as jwt.JwtPayload;
      assert.equal(payload.sub, user.id);
    });

    it('issues a token that authenticates subsequent requests', async () => {
      const { user } = await createTestUser([UserRole.Admin]);
      const { body } = await login({ email: user.email, password: TEST_PASSWORD });

      const me = await ctx.request(ApiPath.AuthMe, { token: body.data.accessToken });
      assert.equal(me.status, 200);
      assert.equal(me.body.data.email, user.email);

      const created = await ctx.request(ApiPath.Users, {
        method: 'POST',
        token: body.data.accessToken,
        body: { email: 'new@test.local', password: TEST_PASSWORD, firstName: 'N', lastName: 'U', class: TEST_CLASS },
      });
      assert.equal(created.status, 201);
    });

    it('accepts the email in any case and with surrounding whitespace', async () => {
      const { user } = await createTestUser();
      const res = await login({ email: `  ${user.email.toUpperCase()} `, password: TEST_PASSWORD });
      assert.equal(res.status, 200);
    });

    it('lets a user created through the API log in with their initial password', async () => {
      const { token } = await createTestUser([UserRole.Admin]);
      const password = 'initial-password-123';
      await ctx.request(ApiPath.Users, {
        method: 'POST', token,
        body: { email: 'fresh@test.local', password, firstName: 'F', lastName: 'U', class: TEST_CLASS },
      });
      assert.equal((await login({ email: 'fresh@test.local', password })).status, 200);
    });

    it('rejects a wrong password with INVALID_CREDENTIALS (401)', async () => {
      const { user } = await createTestUser();
      const res = await login({ email: user.email, password: 'wrong-password' });
      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, ApiErrorCode.InvalidCredentials);
    });

    it('is case-sensitive for passwords', async () => {
      const { user } = await createTestUser();
      const res = await login({ email: user.email, password: TEST_PASSWORD.toUpperCase() });
      assert.equal(res.status, 401);
    });

    it('does not trim passwords', async () => {
      const { user } = await createTestUser();
      const res = await login({ email: user.email, password: ` ${TEST_PASSWORD} ` });
      assert.equal(res.status, 401);
    });

    it('returns the identical error for an unknown email (no user enumeration)', async () => {
      const { user } = await createTestUser();
      const wrongPassword = await login({ email: user.email, password: 'wrong-password' });
      const unknownEmail = await login({ email: 'nobody@test.local', password: 'wrong-password' });
      assert.equal(unknownEmail.status, wrongPassword.status);
      assert.deepEqual(unknownEmail.body, wrongPassword.body);
    });

    it('fails safely for a user whose stored hash is malformed', async () => {
      const { user } = await createTestUser();
      await UserModel.updateOne({ _id: user._id }, { passwordHash: 'garbage' });
      const res = await login({ email: user.email, password: TEST_PASSWORD });
      assert.equal(res.status, 401);
    });

    const invalid: Array<[name: string, body: unknown, path: string]> = [
      ['missing email', { password: TEST_PASSWORD }, 'email'],
      ['invalid email', { email: 'nope', password: TEST_PASSWORD }, 'email'],
      ['missing password', { email: 'a@test.local' }, 'password'],
      ['empty password', { email: 'a@test.local', password: '' }, 'password'],
      ['oversized password', { email: 'a@test.local', password: 'x'.repeat(129) }, 'password'],
      ['unknown field', { email: 'a@test.local', password: TEST_PASSWORD, remember: true }, ''],
    ];
    for (const [name, body, path] of invalid) {
      it(`rejects ${name} (400)`, async () => {
        const res = await login(body);
        assert.equal(res.status, 400);
        assert.equal(res.body.error.code, ApiErrorCode.ValidationError);
        assert.ok(res.body.error.details.some((d: { path: string }) => d.path === path));
      });
    }

    it('does not apply password creation rules at login (short passwords just fail auth)', async () => {
      const { user } = await createTestUser();
      const res = await login({ email: user.email, password: 'short' });
      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, ApiErrorCode.InvalidCredentials);
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns the current user', async () => {
      const { user, token } = await createTestUser();
      const res = await ctx.request(ApiPath.AuthMe, { token });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.id, user.id);
      assert.deepEqual(res.body.data.roles, [UserRole.User]);
      assert.equal('passwordHash' in res.body.data, false);
    });

    it('requires a token (401)', async () => {
      const res = await ctx.request(ApiPath.AuthMe);
      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, ApiErrorCode.Unauthorized);
    });
  });
});
