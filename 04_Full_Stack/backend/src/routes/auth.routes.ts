import { Router } from 'express';
import { z } from 'zod';
import type { DataStore } from '../db/repository.js';
import { AuthService } from '../services/auth.service.js';
import { validate } from '../middleware/validate.js';

const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
    email: z.string().trim().email('Valid email is required'),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    role: z.enum(['admin', 'member']).default('member'),
  }),
});

const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email('Valid email is required'),
    password: z.string().min(1, 'Password is required'),
  }),
});

export function createAuthRouter(
  authService: AuthService,
  store: DataStore,
  authenticate: ReturnType<typeof import('../middleware/auth.js').createAuthenticateMiddleware>
): Router {
  const router = Router();

  router.post('/register', validate(registerSchema), async (req, res, next) => {
    try {
      const result = await authService.register(req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', validate(loginSchema), async (req, res, next) => {
    try {
      const result = await authService.login(req.body);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', authenticate, async (req, res, next) => {
    try {
      const user = await store.findUserById(req.user!.sub);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
