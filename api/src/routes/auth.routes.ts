import { Router } from 'express';
import {
  ApiErrorCode,
  ApiPath,
  TokenType,
  loginSchema,
  type ApiResponse,
  type LoginRequest,
  type LoginResponse,
  type User,
} from '@repa/shared';
import { verifyAgainstDummy, verifyPassword } from '../auth/password.js';
import { signAccessToken } from '../auth/tokens.js';
import { HttpError } from '../errors/http-error.js';
import { authenticate } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { UserModel, toUserDto } from '../models/user.model.js';

export const authRouter = Router();

/** POST /api/auth/login — exchange email + password for an access token. */
authRouter.post(ApiPath.AuthLogin, validateBody(loginSchema), async (req, res) => {
  const { email, password } = req.body as Required<LoginRequest>;

  const user = await UserModel.findOne({ email }).select('+passwordHash');
  const valid = user ? await verifyPassword(password, user.passwordHash) : await verifyAgainstDummy(password);

  // Same response for unknown email and wrong password, so emails cannot be enumerated.
  if (!user || !valid) {
    throw new HttpError(401, ApiErrorCode.InvalidCredentials, 'Invalid email or password');
  }

  const { token, expiresIn } = signAccessToken(user.id);
  const body: ApiResponse<LoginResponse> = {
    data: { accessToken: token, tokenType: TokenType.Bearer, expiresIn, user: toUserDto(user) },
  };
  res.json(body);
});

/** GET /api/auth/me — the user the access token belongs to. */
authRouter.get(ApiPath.AuthMe, authenticate, (req, res) => {
  const body: ApiResponse<User> = { data: toUserDto(req.user!) };
  res.json(body);
});
