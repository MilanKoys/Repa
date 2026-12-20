import { z } from 'zod';

export const PASSWORD_MIN_LENGTH = 8;
/** Upper bound keeps hashing cost bounded for very long inputs. */
export const PASSWORD_MAX_LENGTH = 128;

/** Trimmed, lowercased email. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Invalid email address').max(254));

/** Rules for choosing a new password. Never trimmed: whitespace is significant. */
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters`);
