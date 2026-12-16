import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

function createInMemoryRepo() {
  let nextId = 1;
  const store = [];
  return {
    list: async () => [...store],
    create: async ({ title, category }) => {
      const doc = { _id: String(nextId++), title, category, completed: false };
      store.unshift(doc);
      return doc;
    },
    toggle: async (id) => {
      const doc = store.find((i) => i._id === id);
      if (!doc) return null;
      doc.completed = !doc.completed;
      return doc;
    },
    remove: async (id) => {
      const idx = store.findIndex((i) => i._id === id);
      if (idx === -1) return null;
      return store.splice(idx, 1)[0];
    },
  };
}

describe('MERN DevOps Backend API', () => {
  let app;
  let dbReady;

  beforeEach(() => {
    dbReady = 1;
    app = createApp({
      itemRepo: createInMemoryRepo(),
      getDbReadyState: () => dbReady,
    });
  });

  it('GET /health returns 200 and connected status', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });

  it('GET /ready returns 503 when DB is disconnected', async () => {
    dbReady = 0;
    const res = await request(app).get('/ready');
    expect(res.status).toBe(503);
    expect(res.body.ready).toBe(false);
  });

  it('POST /api/items validates input and supports CRUD lifecycle', async () => {
    const bad = await request(app).post('/api/items').send({ title: '' });
    expect(bad.status).toBe(400);

    const created = await request(app)
      .post('/api/items')
      .send({ title: 'Configure multi-stage Dockerfile', category: 'chore' });
    expect(created.status).toBe(201);
    const id = created.body.item._id;

    const toggled = await request(app).patch(`/api/items/${id}/toggle`);
    expect(toggled.status).toBe(200);
    expect(toggled.body.item.completed).toBe(true);

    const del = await request(app).delete(`/api/items/${id}`);
    expect(del.status).toBe(204);
  });
});
