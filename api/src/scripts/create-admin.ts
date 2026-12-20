/**
 * Bootstrap an admin (or promote an existing user) and print an access token.
 * Usage: npm run create-admin -w api -- <email> <firstName> <lastName>
 */
import { UserRole, createUserSchema } from '@repa/shared';
import { connectDb, disconnectDb } from '../config/db.js';
import { signAccessToken } from '../middleware/auth.js';
import { UserModel } from '../models/user.model.js';

const [email, firstName, lastName] = process.argv.slice(2);
const parsed = createUserSchema.safeParse({ email, firstName, lastName, roles: [UserRole.Admin] });
if (!parsed.success) {
  console.error('Usage: npm run create-admin -w api -- <email> <firstName> <lastName>');
  for (const issue of parsed.error.issues) console.error(`  ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

await connectDb();
await UserModel.syncIndexes();

const { email: normalizedEmail, firstName: first, lastName: last } = parsed.data;
const user = await UserModel.findOneAndUpdate(
  { email: normalizedEmail },
  { $setOnInsert: { firstName: first, lastName: last }, $addToSet: { roles: UserRole.Admin } },
  { upsert: true, new: true },
);
console.log(`Admin ready: ${user.email} (${user.id})`);
console.log(`Access token:\n${signAccessToken(user.id)}`);

await disconnectDb();
