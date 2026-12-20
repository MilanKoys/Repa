import express from 'express';
import cors from 'cors';
import { ApiPath, HealthState, nowIso, todayIn, type ApiResponse, type HealthStatus } from '@repa/shared';
import { createMailer, type Mailer } from './mail/mailer.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { env } from './config/env.js';
import { createAttendanceRouter } from './routes/attendance.routes.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createReviewRouter } from './routes/review.routes.js';
import { seasonsRouter } from './routes/seasons.routes.js';
import { usersRouter } from './routes/users.routes.js';

export interface AppDependencies {
  mailer: Mailer;
  /** Today's date (YYYY-MM-DD); decides which attendance weeks are unlocked. */
  today: () => string;
}

const defaultDependencies = (): AppDependencies => ({
  mailer: createMailer(),
  today: () => todayIn(env.APP_TIMEZONE),
});

export function createApp({ mailer, today }: AppDependencies = defaultDependencies()) {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get(ApiPath.Health, (_req, res) => {
    const body: ApiResponse<HealthStatus> = { data: { status: HealthState.Ok, timestamp: nowIso() } };
    res.json(body);
  });

  app.use(createAuthRouter({ mailer }));
  app.use(usersRouter);
  app.use(seasonsRouter);
  app.use(createAttendanceRouter({ today }));
  app.use(createReviewRouter({ today }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
