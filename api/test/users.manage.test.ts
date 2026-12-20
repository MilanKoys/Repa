import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { ApiErrorCode, ApiPath, UserRole, buildApiPath, type User } from '@repa/shared';
import {
  TEST_CLASS,
  TEST_PASSWORD,
  clearDatabase,
  createTestUser,
  startTestServer,
  type TestContext,
} from './helpers.js';
import { verifyPassword } from '../src/auth/password.js';
import { UserModel } from '../src/models/user.model.js';

const userPath = (id: string) => buildApiPath(ApiPath.UserById, { id });

describe('user management (admin)', () => {
  let ctx: TestContext;
  let admin: Awaited<ReturnType<typeof createTestUser>>;

  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx.close(); });
  beforeEach(async () => {
    await clearDatabase();
    admin = await createTestUser([UserRole.Admin], 'admin@test.local', 9);
  });

  const asAdmin = (path: string, method = 'GET', body?: unknown) =>
    ctx.request(path, { method, token: admin.token, ...(body === undefined ? {} : { body }) });

  describe('access control', () => {
    const routes: Array<[label: string, method: string, path: () => string]> = [
      ['list users', 'GET', () => ApiPath.Users],
      ['get user', 'GET', () => userPath(admin.user.id)],
      ['update user', 'PATCH', () => userPath(admin.user.id)],
      ['delete user', 'DELETE', () => userPath(admin.user.id)],
    ];
    for (const [label, method, path] of routes) {
      const body = method === 'PATCH' ? { firstName: 'X' } : undefined;
      it(`${label} requires a token (401)`, async () => {
        assert.equal((await ctx.request(path(), { method, body })).status, 401);
      });
      it(`${label} requires the admin role (403)`, async () => {
        const { token } = await createTestUser([UserRole.User]);
        const res = await ctx.request(path(), { method, token, body });
        assert.equal(res.status, 403);
        assert.equal(res.body.error.code, ApiErrorCode.Forbidden);
      });
    }
  });

  describe('GET /api/users', () => {
    it('lists all users sorted by class, last name, first name', async () => {
      await UserModel.create([
        { email: 'b@test.local', passwordHash: 'x', firstName: 'Bea', lastName: 'Zed', class: 2 },
        { email: 'a@test.local', passwordHash: 'x', firstName: 'Al', lastName: 'Zed', class: 2 },
        { email: 'c@test.local', passwordHash: 'x', firstName: 'Cy', lastName: 'Alpha', class: 2 },
        { email: 'd@test.local', passwordHash: 'x', firstName: 'Di', lastName: 'Omega', class: 1 },
      ]);
      const res = await asAdmin(ApiPath.Users);
      assert.equal(res.status, 200);
      assert.deepEqual(
        res.body.data.map((u: User) => u.email),
        ['d@test.local', 'c@test.local', 'a@test.local', 'b@test.local', 'admin@test.local'],
      );
    });

    it('never exposes password data', async () => {
      const res = await asAdmin(ApiPath.Users);
      for (const user of res.body.data) {
        assert.equal('passwordHash' in user, false);
        assert.equal('passwordChangedAt' in user, false);
      }
    });
  });

  describe('GET /api/users/:id', () => {
    it('returns the user', async () => {
      const { user } = await createTestUser([UserRole.User], 'one@test.local', 4);
      const res = await asAdmin(userPath(user.id));
      assert.equal(res.status, 200);
      assert.equal(res.body.data.email, 'one@test.local');
      assert.equal(res.body.data.class, 4);
    });

    it('returns 404 for an unknown id', async () => {
      const res = await asAdmin(userPath(new Types.ObjectId().toString()));
      assert.equal(res.status, 404);
      assert.equal(res.body.error.code, ApiErrorCode.NotFound);
    });

    it('returns 404 for a malformed id', async () => {
      assert.equal((await asAdmin(userPath('not-an-id'))).status, 404);
    });
  });

  describe('PATCH /api/users/:id', () => {
    it('updates the given fields only', async () => {
      const { user } = await createTestUser([UserRole.User], 'one@test.local', 4);
      const res = await asAdmin(userPath(user.id), 'PATCH', { firstName: ' Grace ', class: 7 });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.firstName, 'Grace');
      assert.equal(res.body.data.class, 7);
      assert.equal(res.body.data.email, 'one@test.local');
      assert.equal(res.body.data.lastName, user.lastName);
    });

    it('updates email (normalized) and roles', async () => {
      const { user } = await createTestUser();
      const res = await asAdmin(userPath(user.id), 'PATCH', {
        email: ' New@Test.Local ',
        roles: [UserRole.Admin, UserRole.Admin],
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.email, 'new@test.local');
      assert.deepEqual(res.body.data.roles, [UserRole.Admin]);
    });

    it('sets a new password and ends the user\'s existing sessions', async () => {
      const target = await createTestUser();
      assert.equal((await ctx.request(ApiPath.AuthMe, { token: target.token })).status, 200);

      // Ensure the change lands in a later second than the old token's iat.
      await new Promise((resolve) => setTimeout(resolve, 1100));
      const res = await asAdmin(userPath(target.user.id), 'PATCH', { password: 'brand-new-password' });
      assert.equal(res.status, 200);

      const doc = await UserModel.findById(target.user.id).select('+passwordHash');
      assert.ok(await verifyPassword('brand-new-password', doc!.passwordHash));
      assert.equal((await ctx.request(ApiPath.AuthMe, { token: target.token })).status, 401);

      const login = await ctx.request(ApiPath.AuthLogin, {
        method: 'POST', body: { email: target.user.email, password: 'brand-new-password' },
      });
      assert.equal(login.status, 200);
      assert.equal((await ctx.request(ApiPath.AuthMe, { token: login.body.data.accessToken })).status, 200);
    });

    it('keeps the password when none is given', async () => {
      const { user } = await createTestUser();
      await asAdmin(userPath(user.id), 'PATCH', { firstName: 'Kept' });
      const doc = await UserModel.findById(user.id).select('+passwordHash');
      assert.ok(await verifyPassword(TEST_PASSWORD, doc!.passwordHash));
    });

    it('returns 409 when changing to an email that is taken', async () => {
      const { user } = await createTestUser();
      const res = await asAdmin(userPath(user.id), 'PATCH', { email: 'admin@test.local' });
      assert.equal(res.status, 409);
      assert.equal(res.body.error.code, ApiErrorCode.Conflict);
    });

    it('allows keeping the same email', async () => {
      const { user } = await createTestUser([UserRole.User], 'same@test.local');
      const res = await asAdmin(userPath(user.id), 'PATCH', { email: 'same@test.local', firstName: 'X' });
      assert.equal(res.status, 200);
    });

    it('lets an admin edit their own profile', async () => {
      const res = await asAdmin(userPath(admin.user.id), 'PATCH', { firstName: 'Me', class: 3 });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.class, 3);
    });

    it('forbids an admin from removing their own admin role', async () => {
      const res = await asAdmin(userPath(admin.user.id), 'PATCH', { roles: [UserRole.User] });
      assert.equal(res.status, 403);
      assert.equal(res.body.error.code, ApiErrorCode.CannotRemoveOwnAdminRole);
      assert.deepEqual((await UserModel.findById(admin.user.id))!.roles, [UserRole.Admin]);
    });

    it('lets an admin demote another admin', async () => {
      const other = await createTestUser([UserRole.Admin]);
      const res = await asAdmin(userPath(other.user.id), 'PATCH', { roles: [UserRole.User] });
      assert.equal(res.status, 200);
      assert.deepEqual(res.body.data.roles, [UserRole.User]);
    });

    const invalid: Array<[name: string, body: unknown, path: string]> = [
      ['empty body', {}, ''],
      ['invalid email', { email: 'nope' }, 'email'],
      ['short password', { password: 'short' }, 'password'],
      ['blank first name', { firstName: '  ' }, 'firstName'],
      ['empty roles', { roles: [] }, 'roles'],
      ['bad class', { class: -1 }, 'class'],
      ['unknown field', { isAdmin: true }, ''],
      ['createdAt', { createdAt: '2000-01-01' }, ''],
    ];
    for (const [name, body, path] of invalid) {
      it(`rejects ${name} (400)`, async () => {
        const { user } = await createTestUser();
        const res = await asAdmin(userPath(user.id), 'PATCH', body);
        assert.equal(res.status, 400);
        assert.ok(res.body.error.details.some((d: { path: string }) => d.path === path), JSON.stringify(res.body));
      });
    }

    describe('users saved before classes existed', () => {
      async function createLegacyUser() {
        const { user } = await createTestUser();
        await UserModel.collection.updateOne({ _id: user._id }, { $unset: { class: '' } });
        return user;
      }

      it('reports the missing class as a validation error (400), not a server error', async () => {
        const user = await createLegacyUser();
        const res = await asAdmin(userPath(user.id), 'PATCH', { firstName: 'X' });
        assert.equal(res.status, 400);
        assert.equal(res.body.error.code, ApiErrorCode.ValidationError);
        assert.ok(res.body.error.details.some((d: { path: string }) => d.path === 'class'));
      });

      it('can be fixed by setting a class', async () => {
        const user = await createLegacyUser();
        const res = await asAdmin(userPath(user.id), 'PATCH', { class: 2 });
        assert.equal(res.status, 200);
        assert.equal(res.body.data.class, 2);
      });
    });

    it('returns 404 for an unknown user', async () => {
      const res = await asAdmin(userPath(new Types.ObjectId().toString()), 'PATCH', { firstName: 'X' });
      assert.equal(res.status, 404);
    });
  });

  describe('DELETE /api/users/:id', () => {
    it('deletes the user (204) and their sessions stop working', async () => {
      const target = await createTestUser();
      const res = await asAdmin(userPath(target.user.id), 'DELETE');
      assert.equal(res.status, 204);
      assert.equal(await UserModel.findById(target.user.id), null);
      assert.equal((await ctx.request(ApiPath.AuthMe, { token: target.token })).status, 401);
    });

    it('forbids deleting yourself', async () => {
      const res = await asAdmin(userPath(admin.user.id), 'DELETE');
      assert.equal(res.status, 403);
      assert.equal(res.body.error.code, ApiErrorCode.CannotDeleteSelf);
      assert.ok(await UserModel.findById(admin.user.id));
    });

    it('returns 404 for an unknown user', async () => {
      assert.equal((await asAdmin(userPath(new Types.ObjectId().toString()), 'DELETE')).status, 404);
    });

    it('frees the email for reuse', async () => {
      const target = await createTestUser([UserRole.User], 'reuse@test.local');
      await asAdmin(userPath(target.user.id), 'DELETE');
      const res = await asAdmin(ApiPath.Users, 'POST', {
        email: 'reuse@test.local', password: TEST_PASSWORD, firstName: 'R', lastName: 'U', class: TEST_CLASS,
      });
      assert.equal(res.status, 201);
    });
  });
});
