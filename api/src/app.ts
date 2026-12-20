import express from 'express';
import cors from 'cors';
import { ApiPath, HealthState, nowIso, type ApiResponse, type HealthStatus } from '@repa/shared';
import { createMailer, type Mailer } from './mail/mailer.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { usersRouter } from './routes/users.routes.js';

export interface AppDependencies {
  mailer: Mailer;
}

export function createApp({ mailer }: AppDependencies = { mailer: createMailer() }) {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get(ApiPath.Health, (_req, res) => {
    const body: ApiResponse<HealthStatus> = { data: { status: HealthState.Ok, timestamp: nowIso() } };
    res.json(body);
  });

  app.use(createAuthRouter({ mailer }));
  app.use(usersRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
