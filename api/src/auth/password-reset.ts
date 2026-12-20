import { createHash, randomBytes } from 'node:crypto';
import { WebQueryParam, WebRoute } from '@repa/shared';
import { env } from '../config/env.js';
import { PasswordResetTokenModel } from '../models/password-reset-token.model.js';

const TOKEN_BYTES = 32;
const MS_PER_MINUTE = 60_000;

export const hashResetToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Creates a new reset token for the user, replacing any previous one. Returns the plain token. */
export async function issueResetToken(userId: string): Promise<string> {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  await PasswordResetTokenModel.deleteMany({ userId });
  await PasswordResetTokenModel.create({
    userId,
    tokenHash: hashResetToken(token),
    expiresAt: new Date(Date.now() + env.PASSWORD_RESET_TTL_MINUTES * MS_PER_MINUTE),
  });
  return token;
}

/**
 * Atomically consumes a valid, unexpired token (so it works only once).
 * Returns the user id, or undefined if the token is unknown, used or expired.
 */
export async function consumeResetToken(token: string): Promise<string | undefined> {
  const record = await PasswordResetTokenModel.findOneAndDelete({
    tokenHash: hashResetToken(token),
    expiresAt: { $gt: new Date() },
  });
  return record?.userId.toString();
}

export function resetPasswordUrl(token: string): string {
  const url = new URL(WebRoute.ResetPassword, env.WEB_APP_URL.endsWith('/') ? env.WEB_APP_URL : `${env.WEB_APP_URL}/`);
  url.searchParams.set(WebQueryParam.Token, token);
  return url.toString();
}
