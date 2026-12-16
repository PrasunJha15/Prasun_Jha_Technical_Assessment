import { Router } from 'express';
import type { DataStore } from '../db/repository.js';
import { authorize } from '../middleware/auth.js';

export function createUsersRouter(
  store: DataStore,
  authenticate: ReturnType<typeof import('../middleware/auth.js').createAuthenticateMiddleware>
): Router {
  const router = Router();

  router.get('/', authenticate, authorize('admin'), async (_req, res, next) => {
    try {
      const users = await store.listUsers();
      res.json({ users });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
