import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { UserRole, type User } from '@repa/shared';

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    /** Never selected by default; opt in with .select('+passwordHash'). */
    passwordHash: { type: String, required: true, select: false },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    roles: { type: [{ type: String, enum: Object.values(UserRole) }], required: true, default: [UserRole.User] },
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
    roles: [...doc.roles] as UserRole[],
    createdAt: doc.createdAt.toISOString(),
  };
}
