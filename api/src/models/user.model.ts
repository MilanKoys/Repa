import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { CLASS_MAX, CLASS_MIN, UserRole, type User } from '@repa/shared';

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    /** Never selected by default; opt in with .select('+passwordHash'). */
    passwordHash: { type: String, required: true, select: false },
    /** Access tokens issued before this moment are rejected. */
    passwordChangedAt: { type: Date },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    class: { type: Number, required: true, min: CLASS_MIN, max: CLASS_MAX },
    roles: { type: [{ type: String, enum: Object.values(UserRole) }], required: true, default: [UserRole.User] },
    /** Disabled accounts can't sign in, and their sessions stop working. */
    disabled: { type: Boolean, required: true, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export type UserDoc = HydratedDocument<InferSchemaType<typeof userSchema>>;

export const UserModel = model('User', userSchema);

/** Convert a DB document into the shared wire format. */
export function toUserDto(doc: UserDoc): User {
  return {
    id: doc.id as string,
    email: doc.email,
    firstName: doc.firstName,
    lastName: doc.lastName,
    class: doc.class,
    roles: [...doc.roles] as UserRole[],
    disabled: doc.disabled ?? false,
    createdAt: doc.createdAt.toISOString(),
  };
}
