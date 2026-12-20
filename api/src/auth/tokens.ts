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

export interface VerifiedAccessToken {
  userId: string | undefined;
  /** Seconds since epoch. */
  issuedAt: number | undefined;
}

/** Decodes a valid token. Throws if invalid or expired. */
export function verifyAccessToken(token: string): VerifiedAccessToken {
  const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: [JWT_ALGORITHM] });
  if (typeof payload !== 'object') return { userId: undefined, issuedAt: undefined };
  return { userId: payload.sub, issuedAt: payload.iat };
}

const MS_PER_SECOND = 1000;

/** True if the token was issued before the user's last password change. */
export function issuedBeforePasswordChange(issuedAt: number | undefined, passwordChangedAt: Date | null | undefined): boolean {
  if (!passwordChangedAt) return false;
  if (issuedAt === undefined) return true;
  return issuedAt < Math.floor(passwordChangedAt.getTime() / MS_PER_SECOND);
}
