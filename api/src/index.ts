import { env } from './config/env.js';
import { connectDb } from './config/db.js';
import { AttendanceWeekModel } from './models/attendance-week.model.js';
import { PasswordResetTokenModel } from './models/password-reset-token.model.js';
import { SeasonModel } from './models/season.model.js';
import { UserModel } from './models/user.model.js';
import { createApp } from './app.js';

await connectDb();
// Make sure unique / TTL indexes exist.
await Promise.all(
  [UserModel, PasswordResetTokenModel, SeasonModel, AttendanceWeekModel].map((model) => model.syncIndexes()),
);

createApp().listen(env.PORT, env.HOST, () => {
  console.log(`API listening on http://${env.HOST}:${env.PORT}`);
});
