import type { TokenType } from '../enums/token-type.enum.js';
import type { User } from './user.js';

/** Response of POST /api/auth/login. */
export interface LoginResponse {
  /** Send as `Authorization: <tokenType> <accessToken>`. */
  accessToken: string;
  tokenType: TokenType;
  /** Seconds until the access token expires. */
  expiresIn: number;
  user: User;
}
