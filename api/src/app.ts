import express from 'express';
import cors from 'cors';
import { HealthState, nowIso, type ApiResponse, type HealthStatus } from '@repa/shared';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { authRouter } from './routes/auth.routes.js';
import { usersRouter } from './routes/users.routes.js';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    const body: ApiResponse<HealthStatus> = { data: { status: HealthState.Ok, timestamp: nowIso() } };
    res.json(body);
  });

  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
