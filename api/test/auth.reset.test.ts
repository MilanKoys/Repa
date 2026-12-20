import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ApiErrorCode, ApiPath, WebQueryParam, WebRoute } from '@repa/shared';
import { TEST_PASSWORD, clearDatabase, createTestUser, startTestServer, type TestContext } from './helpers.js';
import { hashResetToken } from '../src/auth/password-reset.js';
import { PasswordResetTokenModel } from '../src/models/password-reset-token.model.js';

const NEW_PASSWORD = 'a-completely-new-password';

describe('password reset', () => {
  let ctx: TestContext;
  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx.close(); });
  beforeEach(async () => {
    await clearDatabase();
    ctx.sentEmails.length = 0;
  });

  const forgot = (email: unknown) => ctx.request(ApiPath.AuthForgotPassword, { method: 'POST', body: { email } });
  const reset = (body: unknown) => ctx.request(ApiPath.AuthResetPassword, { method: 'POST', body });
  const login = (email: string, password: string) =>
    ctx.request(ApiPath.AuthLogin, { method: 'POST', body: { email, password } });

  /** Extracts the token from the reset link in the last email. */
  function tokenFromLastEmail(): string {
    const email = ctx.sentEmails.at(-1);
    assert.ok(email, 'expected an email to be sent');
    const link = email.text.match(/https?:\/\/\S+/)?.[0];
    assert.ok(link, 'expected a link in the email');
    const url = new URL(link);
    assert.equal(url.pathname, `/${WebRoute.ResetPassword}`);
    return url.searchParams.get(WebQueryParam.Token)!;
  }

  describe('POST /api/auth/forgot-password', () => {
    it('emails a reset link to an existing user (202)', async () => {
      const { user } = await createTestUser();
      const res = await forgot(user.email);
      assert.equal(res.status, 202);
      assert.equal(ctx.sentEmails.length, 1);
      assert.equal(ctx.sentEmails[0]!.to, user.email);
      assert.match(ctx.sentEmails[0]!.subject, /reset/i);
      assert.ok(ctx.sentEmails[0]!.html.includes(tokenFromLastEmail()));
    });

    it('normalizes the email', async () => {
      const { user } = await createTestUser();
      await forgot(`  ${user.email.toUpperCase()} `);
      assert.equal(ctx.sentEmails.length, 1);
    });

    it('answers 202 for an unknown email but sends nothing (no enumeration)', async () => {
      const res = await forgot('nobody@test.local');
      assert.equal(res.status, 202);
      assert.equal(ctx.sentEmails.length, 0);
    });

    it('stores only a hash of the token', async () => {
      const { user } = await createTestUser();
      await forgot(user.email);
      const token = tokenFromLastEmail();
      const records = await PasswordResetTokenModel.find({ userId: user._id }).lean();
      assert.equal(records.length, 1);
      assert.equal(records[0]!.tokenHash, hashResetToken(token));
      assert.notEqual(records[0]!.tokenHash, token);
    });

    it('invalidates the previous link when a new one is requested', async () => {
      const { user } = await createTestUser();
      await forgot(user.email);
      const first = tokenFromLastEmail();
      await forgot(user.email);
      const second = tokenFromLastEmail();

      assert.notEqual(first, second);
      assert.equal((await reset({ token: first, password: NEW_PASSWORD })).status, 400);
      assert.equal((await reset({ token: second, password: NEW_PASSWORD })).status, 204);
    });

    it('rejects an invalid email (400)', async () => {
      const res = await forgot('not-an-email');
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, ApiErrorCode.ValidationError);
    });
  });

  describe('POST /api/auth/reset-password', () => {
    it('sets the new password (204); old password stops working', async () => {
      const { user } = await createTestUser();
      await forgot(user.email);
      const res = await reset({ token: tokenFromLastEmail(), password: NEW_PASSWORD });

      assert.equal(res.status, 204);
      assert.equal((await login(user.email, NEW_PASSWORD)).status, 200);
      assert.equal((await login(user.email, TEST_PASSWORD)).status, 401);
    });

    it('ends existing sessions', async () => {
      const { user, token } = await createTestUser();
      await forgot(user.email);
      await new Promise((resolve) => setTimeout(resolve, 1100));
      await reset({ token: tokenFromLastEmail(), password: NEW_PASSWORD });
      assert.equal((await ctx.request(ApiPath.AuthMe, { token })).status, 401);
    });

    it('works only once', async () => {
      const { user } = await createTestUser();
      await forgot(user.email);
      const token = tokenFromLastEmail();
      assert.equal((await reset({ token, password: NEW_PASSWORD })).status, 204);
      const again = await reset({ token, password: 'yet-another-password' });
      assert.equal(again.status, 400);
      assert.equal(again.body.error.code, ApiErrorCode.InvalidResetToken);
    });

    it('rejects an expired token', async () => {
      const { user } = await createTestUser();
      await forgot(user.email);
      const token = tokenFromLastEmail();
      await PasswordResetTokenModel.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
      const res = await reset({ token, password: NEW_PASSWORD });
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, ApiErrorCode.InvalidResetToken);
      assert.equal((await login(user.email, TEST_PASSWORD)).status, 200);
    });

    it('rejects an unknown token', async () => {
      const res = await reset({ token: 'made-up-token', password: NEW_PASSWORD });
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, ApiErrorCode.InvalidResetToken);
    });

    it('applies the password rules (400) without consuming the token', async () => {
      const { user } = await createTestUser();
      await forgot(user.email);
      const token = tokenFromLastEmail();
      const res = await reset({ token, password: 'short' });
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, ApiErrorCode.ValidationError);
      assert.equal((await reset({ token, password: NEW_PASSWORD })).status, 204);
    });

    it('rejects a missing token (400)', async () => {
      const res = await reset({ password: NEW_PASSWORD });
      assert.equal(res.status, 400);
      assert.ok(res.body.error.details.some((d: { path: string }) => d.path === 'token'));
    });

    it('fails cleanly if the user was deleted after requesting a reset', async () => {
      const { user } = await createTestUser();
      await forgot(user.email);
      const token = tokenFromLastEmail();
      await user.deleteOne();
      assert.equal((await reset({ token, password: NEW_PASSWORD })).status, 400);
    });
  });
});
