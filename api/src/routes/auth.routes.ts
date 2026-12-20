import { Router } from 'express';
import {
  ApiErrorCode,
  ApiPath,
  TokenType,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  type ApiResponse,
  type ForgotPasswordRequest,
  type LoginRequest,
  type LoginResponse,
  type ResetPasswordRequest,
  type User,
} from '@repa/shared';
import { hashPassword, verifyAgainstDummy, verifyPassword } from '../auth/password.js';
import { consumeResetToken, issueResetToken, resetPasswordUrl } from '../auth/password-reset.js';
import { signAccessToken } from '../auth/tokens.js';
import { env } from '../config/env.js';
import { HttpError } from '../errors/http-error.js';
import type { Mailer } from '../mail/mailer.js';
import { passwordResetEmail } from '../mail/templates.js';
import { authenticate } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { PasswordResetTokenModel } from '../models/password-reset-token.model.js';
import { UserModel, toUserDto } from '../models/user.model.js';

export function createAuthRouter({ mailer }: { mailer: Mailer }): Router {
  const router = Router();

  /** POST /api/auth/login — exchange email + password for an access token. */
  router.post(ApiPath.AuthLogin, validateBody(loginSchema), async (req, res) => {
    const { email, password } = req.body as Required<LoginRequest>;

    const user = await UserModel.findOne({ email }).select('+passwordHash');
    const valid = user ? await verifyPassword(password, user.passwordHash) : await verifyAgainstDummy(password);

    // Same response for unknown email and wrong password, so emails cannot be enumerated.
    if (!user || !valid) {
      throw new HttpError(401, ApiErrorCode.InvalidCredentials, 'Invalid email or password');
    }
    // Only said after a correct password, so it reveals nothing about which emails exist.
    if (user.disabled) {
      throw new HttpError(403, ApiErrorCode.AccountDisabled, 'This account is disabled. Ask your administrator to enable it.');
    }

    const { token, expiresIn } = signAccessToken(user.id);
    const body: ApiResponse<LoginResponse> = {
      data: { accessToken: token, tokenType: TokenType.Bearer, expiresIn, user: toUserDto(user) },
    };
    res.json(body);
  });

  /** GET /api/auth/me — the user the access token belongs to. */
  router.get(ApiPath.AuthMe, authenticate, (req, res) => {
    const body: ApiResponse<User> = { data: toUserDto(req.user!) };
    res.json(body);
  });

  /**
   * POST /api/auth/forgot-password — email a reset link if the account exists.
   * Always answers 202 so the response does not reveal whether an email is registered.
   */
  router.post(ApiPath.AuthForgotPassword, validateBody(forgotPasswordSchema), async (req, res) => {
    const { email } = req.body as ForgotPasswordRequest;
    const user = await UserModel.findOne({ email });

    // Disabled accounts get no reset link; the 202 below looks the same either way.
    if (user && !user.disabled) {
      const token = await issueResetToken(user.id);
      try {
        await mailer.send(
          passwordResetEmail({
            to: user.email,
            firstName: user.firstName,
            resetUrl: resetPasswordUrl(token),
            expiresInMinutes: env.PASSWORD_RESET_TTL_MINUTES,
          }),
        );
      } catch (err) {
        // Don't leak delivery problems to the client (it would reveal the account exists).
        console.error('Failed to send password reset email', err);
      }
    }
    res.status(202).end();
  });

  /** POST /api/auth/reset-password — set a new password using a token from the email. */
  router.post(ApiPath.AuthResetPassword, validateBody(resetPasswordSchema), async (req, res) => {
    const { token, password } = req.body as ResetPasswordRequest;

    const userId = await consumeResetToken(token);
    const user = userId ? await UserModel.findById(userId) : null;
    if (!user || user.disabled) {
      throw new HttpError(400, ApiErrorCode.InvalidResetToken, 'This reset link is invalid or has expired');
    }

    await UserModel.updateOne(
      { _id: user._id },
      { passwordHash: await hashPassword(password), passwordChangedAt: new Date() },
    );
    await PasswordResetTokenModel.deleteMany({ userId: user._id });
    res.status(204).end();
  });

  return router;
}
