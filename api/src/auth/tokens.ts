import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

/** Pinned so a token can never pick its own algorithm (e.g. "none"). */
const JWT_ALGORITHM: jwt.Algorithm = 'HS256';

export interface SignedAccessToken {
  token: string;
  /** Seconds until expiry. */
  expiresIn: number;
}

export function signAccessToken(userId: string): SignedAccessToken {
  const token = jwt.sign({}, env.JWT_SECRET, {
    algorithm: JWT_ALGORITHM,
    subject: userId,
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] & string,
  });
  const { iat, exp } = jwt.decode(token) as jwt.JwtPayload;
  return { token, expiresIn: exp! - iat! };
}

/** Returns the user id (subject) of a valid token. Throws if invalid or expired. */
export function verifyAccessToken(token: string): string | undefined {
  const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: [JWT_ALGORITHM] });
  return typeof payload === 'object' ? payload.sub : undefined;
}
