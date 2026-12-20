import { Schema, Types, model } from 'mongoose';

/**
 * One pending password reset. Only a SHA-256 hash of the token is stored, so a
 * database leak does not expose usable links. MongoDB removes expired documents (TTL index).
 */
const passwordResetTokenSchema = new Schema({
  userId: { type: Types.ObjectId, ref: 'User', required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});

export const PasswordResetTokenModel = model('PasswordResetToken', passwordResetTokenSchema);
