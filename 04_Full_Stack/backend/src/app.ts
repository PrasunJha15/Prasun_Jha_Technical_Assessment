import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import type { DataStore } from './db/repository.js';
import { createAuthenticateMiddleware } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { AuthService } from './services/auth.service.js';
import { TaskService } from './services/task.service.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createUsersRouter } from './routes/users.routes.js';
import { createTasksRouter } from './routes/tasks.routes.js';

export interface AppOptions {
  store: DataStore;
  jwtSecret?: string;
  corsOrigin?: string;
}

export function createApp({
  store,
  jwtSecret = process.env.JWT_SECRET || 'dev-taskpulse-secret-change-in-prod',
  corsOrigin = process.env.CORS_ORIGIN || '*',
}: AppOptions) {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: corsOrigin === '*' ? '*' : corsOrigin.split(',') }));
  app.use(express.json({ limit: '200kb' }));

  const authenticate = createAuthenticateMiddleware(jwtSecret);
  const authService = new AuthService(store, jwtSecret);
  const taskService = new TaskService(store);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'taskpulse-backend', version: '1.0.0' });
  });

  app.use('/api/auth', createAuthRouter(authService, store, authenticate));
  app.use('/api/users', createUsersRouter(store, authenticate));
  app.use('/api/tasks', createTasksRouter(taskService, authenticate));

  app.use(errorHandler);

  return app;
}
