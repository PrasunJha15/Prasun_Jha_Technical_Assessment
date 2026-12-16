import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { ItemModel } from './models/Item.js';

const ALLOWED_CATEGORIES = ['feature', 'bug', 'chore'];

export function createApp({ itemRepo, getDbReadyState } = {}) {
  const app = express();
  const startedAt = Date.now();

  const repo = itemRepo ?? {
    list: () => ItemModel.find().sort({ createdAt: -1 }).lean(),
    create: (data) => ItemModel.create(data),
    toggle: async (id) => {
      const doc = await ItemModel.findById(id);
      if (!doc) return null;
      doc.completed = !doc.completed;
      await doc.save();
      return doc.toObject();
    },
    remove: (id) => ItemModel.findByIdAndDelete(id), // unslop-ignore: Mongoose built-in method
  };

  const dbStateFn = getDbReadyState ?? (() => mongoose.connection.readyState);

  app.use(helmet());
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*',
    })
  );
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => {
    const dbState = dbStateFn();
    const stateLabel = dbState === 1 ? 'connected' : dbState === 2 ? 'connecting' : 'disconnected';
    res.status(200).json({
      status: 'ok',
      service: 'mern-devops-backend',
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
      database: stateLabel,
      version: process.env.APP_VERSION || '1.0.0',
    });
  });

  app.get('/ready', (_req, res) => {
    const ready = dbStateFn() === 1;
    res.status(ready ? 200 : 503).json({ ready });
  });

  app.get('/api/items', async (_req, res, next) => {
    try {
      const items = await repo.list();
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/items', async (req, res, next) => {
    try {
      const { title, category = 'feature' } = req.body ?? {};
      if (typeof title !== 'string' || title.trim().length < 1 || title.trim().length > 140) {
        return res.status(400).json({ error: 'Title must be 1 to 140 characters' });
      }
      if (!ALLOWED_CATEGORIES.includes(category)) {
        return res.status(400).json({ error: `Category must be one of: ${ALLOWED_CATEGORIES.join(', ')}` });
      }
      const item = await repo.create({ title: title.trim(), category });
      res.status(201).json({ item });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/items/:id/toggle', async (req, res, next) => {
    try {
      const updated = await repo.toggle(req.params.id);
      if (!updated) return res.status(404).json({ error: 'Item not found' });
      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/items/:id', async (req, res, next) => {
    try {
      const removed = await repo.remove(req.params.id);
      if (!removed) return res.status(404).json({ error: 'Item not found' });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON payload' });
    }
    return res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
