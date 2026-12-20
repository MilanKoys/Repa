import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ApiErrorCode, UserRole, type User } from '@repa/shared';
import { clearDatabase, createTestUser, startTestServer, type TestContext } from './helpers.js';
import { UserModel } from '../src/models/user.model.js';

describe('POST /api/users', () => {
  let ctx: TestContext;
  let adminToken: string;

  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx.close(); });
  beforeEach(async () => {
    await clearDatabase();
    ({ token: adminToken } = await createTestUser([UserRole.Admin]));
  });

  const create = (body: unknown) =>
    ctx.request('/api/users', { method: 'POST', token: adminToken, body });

  describe('success', () => {
    it('creates a user and returns 201 with the user DTO', async () => {
      const before = Date.now();
      const res = await create({ email: 'jane@test.local', firstName: 'Jane', lastName: 'Doe' });

      assert.equal(res.status, 201);
      const user: User = res.body.data;
      assert.match(user.id, /^[a-f0-9]{24}$/);
      assert.equal(user.email, 'jane@test.local');
      assert.equal(user.firstName, 'Jane');
      assert.equal(user.lastName, 'Doe');
      assert.ok(Date.parse(user.createdAt) >= before - 1000);
      assert.equal(res.headers.get('location'), `/api/users/${user.id}`);
      assert.deepEqual(Object.keys(user).sort(), ['createdAt', 'email', 'firstName', 'id', 'lastName', 'roles']);
    });

    it('persists the user in the database', async () => {
      const res = await create({ email: 'jane@test.local', firstName: 'Jane', lastName: 'Doe' });
      const doc = await UserModel.findById(res.body.data.id);
      assert.ok(doc);
      assert.equal(doc.email, 'jane@test.local');
      assert.ok(doc.createdAt instanceof Date);
    });

    it('defaults roles to [UserRole.User]', async () => {
      const res = await create({ email: 'a@test.local', firstName: 'A', lastName: 'B' });
      assert.deepEqual(res.body.data.roles, [UserRole.User]);
    });

    it('accepts admin roles and removes duplicates', async () => {
      const res = await create({
        email: 'a@test.local', firstName: 'A', lastName: 'B', roles: [UserRole.Admin, UserRole.User, UserRole.Admin],
      });
      assert.equal(res.status, 201);
      assert.deepEqual(res.body.data.roles, [UserRole.Admin, UserRole.User]);
    });

    it('normalizes email (trim + lowercase) and trims names', async () => {
      const res = await create({ email: '  Jane.DOE@Test.Local ', firstName: ' Jane ', lastName: ' Doe ' });
      assert.equal(res.status, 201);
      assert.equal(res.body.data.email, 'jane.doe@test.local');
      assert.equal(res.body.data.firstName, 'Jane');
      assert.equal(res.body.data.lastName, 'Doe');
    });
  });

  describe('uniqueness', () => {
    it('returns 409 for a duplicate email', async () => {
      await create({ email: 'dup@test.local', firstName: 'A', lastName: 'B' });
      const res = await create({ email: 'dup@test.local', firstName: 'C', lastName: 'D' });
      assert.equal(res.status, 409);
      assert.equal(res.body.error.code, ApiErrorCode.Conflict);
      assert.equal(res.body.error.details[0].path, 'email');
    });

    it('treats emails differing only in case as duplicates', async () => {
      await create({ email: 'dup@test.local', firstName: 'A', lastName: 'B' });
      const res = await create({ email: 'DUP@Test.Local', firstName: 'C', lastName: 'D' });
      assert.equal(res.status, 409);
    });

    it('creates only one user when the same email is posted concurrently', async () => {
      const body = { email: 'race@test.local', firstName: 'A', lastName: 'B' };
      const results = await Promise.all([create(body), create(body), create(body)]);
      assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409]);
      assert.equal(await UserModel.countDocuments({ email: 'race@test.local' }), 1);
    });
  });

  describe('validation', () => {
    const valid = { email: 'ok@test.local', firstName: 'Ok', lastName: 'Ok' };

    const cases: Array<[name: string, body: unknown, path: string]> = [
      ['missing email', { firstName: 'A', lastName: 'B' }, 'email'],
      ['invalid email', { ...valid, email: 'not-an-email' }, 'email'],
      ['too long email', { ...valid, email: `${'a'.repeat(250)}@x.io` }, 'email'],
      ['missing firstName', { email: valid.email, lastName: 'B' }, 'firstName'],
      ['blank firstName', { ...valid, firstName: '   ' }, 'firstName'],
      ['missing lastName', { email: valid.email, firstName: 'A' }, 'lastName'],
      ['non-string lastName', { ...valid, lastName: 42 }, 'lastName'],
      ['empty roles', { ...valid, roles: [] }, 'roles'],
      ['unknown role', { ...valid, roles: ['owner'] }, 'roles.0'],
      ['roles not an array', { ...valid, roles: UserRole.Admin }, 'roles'],
      ['unknown field', { ...valid, isAdmin: true }, ''],
      ['client-supplied createdAt', { ...valid, createdAt: '2000-01-01' }, ''],
    ];

    for (const [name, body, path] of cases) {
      it(`rejects ${name} (400)`, async () => {
        const res = await create(body);
        assert.equal(res.status, 400);
        assert.equal(res.body.error.code, ApiErrorCode.ValidationError);
        assert.ok(
          res.body.error.details.some((d: { path: string }) => d.path === path),
          `expected an issue at "${path}", got ${JSON.stringify(res.body.error.details)}`,
        );
      });
    }

    it('reports all issues at once', async () => {
      const res = await create({ email: 'x', firstName: '', roles: ['owner'] });
      const paths = res.body.error.details.map((d: { path: string }) => d.path).sort();
      assert.deepEqual(paths, ['email', 'firstName', 'lastName', 'roles.0']);
    });

    it('rejects malformed JSON (400)', async () => {
      const res = await create('{not json');
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, ApiErrorCode.ValidationError);
    });

    it('rejects an empty body (400)', async () => {
      const res = await ctx.request('/api/users', { method: 'POST', token: adminToken });
      assert.equal(res.status, 400);
    });

    it('does not create anything when validation fails', async () => {
      await create({ email: 'bad' });
      assert.equal(await UserModel.countDocuments(), 1); // only the admin from beforeEach
    });
  });
});
