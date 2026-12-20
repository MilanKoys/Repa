/**
 * Bootstrap an admin, or promote an existing user to admin.
 * Usage: npm run create-admin -w api -- <email> <firstName> <lastName> <class>
 * For a new user the password is read from ADMIN_PASSWORD, or prompted for.
 */
import { createInterface } from 'node:readline/promises';
import { UserRole, createUserSchema } from '@repa/shared';
import { hashPassword } from '../auth/password.js';
import { connectDb, disconnectDb } from '../config/db.js';
import { UserModel } from '../models/user.model.js';

const USAGE = 'Usage: npm run create-admin -w api -- <email> <firstName> <lastName> <class>';

const [email, firstName, lastName, classArg] = process.argv.slice(2);
if (!email || !firstName || !lastName || !classArg) {
  console.error(USAGE);
  process.exit(1);
}

await connectDb();
await UserModel.syncIndexes();

const existing = await UserModel.findOne({ email: email.trim().toLowerCase() });
if (existing) {
  await UserModel.updateOne({ _id: existing._id }, { $addToSet: { roles: UserRole.Admin } });
  console.log(`Promoted existing user to admin: ${existing.email} (${existing.id})`);
} else {
  const password = process.env.ADMIN_PASSWORD ?? (await prompt('Password for the new admin: '));
  const parsed = createUserSchema.safeParse({
    email,
    password,
    firstName,
    lastName,
    class: Number(classArg),
    roles: [UserRole.Admin],
  });
  if (!parsed.success) {
    console.error(USAGE);
    for (const issue of parsed.error.issues) console.error(`  ${issue.path.join('.')}: ${issue.message}`);
    await disconnectDb();
    process.exit(1);
  }
  const { password: plain, ...input } = parsed.data;
  const user = await UserModel.create({ ...input, passwordHash: await hashPassword(plain) });
  console.log(`Created admin: ${user.email} (${user.id})`);
}
console.log('Log in with POST /api/auth/login to get an access token.');

await disconnectDb();

async function prompt(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await rl.question(question);
  } finally {
    rl.close();
  }
}
