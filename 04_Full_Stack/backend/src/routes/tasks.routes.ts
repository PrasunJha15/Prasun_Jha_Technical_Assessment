import { Router } from 'express';
import { z } from 'zod';
import { TaskService } from '../services/task.service.js';
import { authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ValidationError } from '../utils/errors.js';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const createTaskSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1, 'Title is required').max(160),
    description: z.string().max(2000).optional().default(''),
    status: z.enum(['Pending', 'In Progress', 'Completed']).optional().default('Pending'),
    priority: z.enum(['Low', 'Medium', 'High']).optional().default('Medium'),
    dueDate: z
      .union([z.string().regex(isoDateRegex, 'dueDate must be YYYY-MM-DD'), z.null()])
      .optional()
      .default(null),
    assignedTo: z.union([z.number().int().positive(), z.null()]).optional().default(null),
  }),
});

const updateTaskSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1).max(160).optional(),
    description: z.string().max(2000).optional(),
    status: z.enum(['Pending', 'In Progress', 'Completed']).optional(),
    priority: z.enum(['Low', 'Medium', 'High']).optional(),
    dueDate: z.union([z.string().regex(isoDateRegex, 'dueDate must be YYYY-MM-DD'), z.null()]).optional(),
    assignedTo: z.union([z.number().int().positive(), z.null()]).optional(),
  }),
});

function parseIdParam(rawId: string): number {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ValidationError('Invalid task ID');
  }
  return id;
}

export function createTasksRouter(
  taskService: TaskService,
  authenticate: ReturnType<typeof import('../middleware/auth.js').createAuthenticateMiddleware>
): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/stats', async (req, res, next) => {
    try {
      const stats = await taskService.getStats(req.user!);
      res.json({ stats });
    } catch (err) {
      next(err);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      const { status, priority, assignedTo, search } = req.query;
      const filter: {
        status?: 'Pending' | 'In Progress' | 'Completed';
        priority?: 'Low' | 'Medium' | 'High';
        assignedTo?: number;
        search?: string;
      } = {};

      if (status && ['Pending', 'In Progress', 'Completed'].includes(String(status))) {
        filter.status = String(status) as 'Pending' | 'In Progress' | 'Completed';
      }
      if (priority && ['Low', 'Medium', 'High'].includes(String(priority))) {
        filter.priority = String(priority) as 'Low' | 'Medium' | 'High';
      }
      if (assignedTo !== undefined && assignedTo !== '') {
        const parsedAssignee = Number(assignedTo);
        if (!Number.isInteger(parsedAssignee) || parsedAssignee <= 0) {
          throw new ValidationError('Invalid assignedTo filter');
        }
        filter.assignedTo = parsedAssignee;
      }
      if (search) {
        filter.search = String(search);
      }

      const tasks = await taskService.listTasks(req.user!, filter);
      res.json({ tasks });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', authorize('admin'), validate(createTaskSchema), async (req, res, next) => {
    try {
      const task = await taskService.createTask(req.user!, req.body);
      res.status(201).json({ task });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', validate(updateTaskSchema), async (req, res, next) => {
    try {
      const taskId = parseIdParam(String(req.params.id));
      const task = await taskService.updateTask(req.user!, taskId, req.body);
      res.json({ task });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', authorize('admin'), async (req, res, next) => {
    try {
      const taskId = parseIdParam(String(req.params.id));
      await taskService.deleteTask(req.user!, taskId);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
