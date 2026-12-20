import { env } from './config/env.js';
import { connectDb } from './config/db.js';
import { PasswordResetTokenModel } from './models/password-reset-token.model.js';
import { UserModel } from './models/user.model.js';
import { createApp } from './app.js';

await connectDb();
// Make sure unique / TTL indexes exist.
await Promise.all([UserModel.syncIndexes(), PasswordResetTokenModel.syncIndexes()]);

createApp().listen(env.PORT, () => {
  console.log(`API listening on http://localhost:${env.PORT}`);
});
