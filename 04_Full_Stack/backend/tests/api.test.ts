import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { SqliteDataStore } from '../src/db/repository.js';

describe('TaskPulse Full-Stack Backend API', () => {
  let store: SqliteDataStore;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    store = new SqliteDataStore(':memory:');
    await store.init();
    app = createApp({ store, jwtSecret: 'unit-test-secret' });
  });

  afterEach(async () => {
    await store.close();
  });

  async function registerAndLogin(role: 'admin' | 'member', email: string, name = 'Test User') {
    const res = await request(app).post('/api/auth/register').send({
      name,
      email,
      password: 'Password123!',
      role,
    });
    expect(res.status).toBe(201);
    return res.body as { token: string; user: { id: number; name: string; email: string; role: string } };
  }

  it('enforces JWT authentication and admin-only task creation/deletion', async () => {
    const unauth = await request(app).get('/api/tasks');
    expect(unauth.status).toBe(401);

    const admin = await registerAndLogin('admin', 'admin@acme.dev', 'Admin');
    const member = await registerAndLogin('member', 'dev@acme.dev', 'Dev');

    // Member cannot create tasks
    const forbiddenCreate = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${member.token}`)
      .send({ title: 'Unauthorized task' });
    expect(forbiddenCreate.status).toBe(403);

    // Admin creates & assigns task to member
    const created = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'Deploy API gateway',
        description: 'Verify JWT middleware',
        priority: 'High',
        dueDate: '2026-12-28',
        assignedTo: member.user.id,
      });
    expect(created.status).toBe(201);
    expect(created.body.task.status).toBe('Pending');
    expect(created.body.task.assignedTo).toBe(member.user.id);

    // Member cannot delete task
    const forbiddenDelete = await request(app)
      .delete(`/api/tasks/${created.body.task.id}`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(forbiddenDelete.status).toBe(403);
  });

  it('allows assigned member to update status only, and blocks editing other members tasks', async () => {
    const admin = await registerAndLogin('admin', 'admin@acme.dev', 'Admin');
    const alice = await registerAndLogin('member', 'alice@acme.dev', 'Alice');
    const bob = await registerAndLogin('member', 'bob@acme.dev', 'Bob');

    const t1 = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'Alice Task', assignedTo: alice.user.id });

    // Alice can update status -> In Progress -> Completed
    const statusUpdate = await request(app)
      .patch(`/api/tasks/${t1.body.task.id}`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ status: 'In Progress' });
    expect(statusUpdate.status).toBe(200);
    expect(statusUpdate.body.task.status).toBe('In Progress');

    // Alice cannot modify title or assignee
    const fieldTamper = await request(app)
      .patch(`/api/tasks/${t1.body.task.id}`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ title: 'Renamed by Member', status: 'Completed' });
    expect(fieldTamper.status).toBe(403);

    // Bob cannot update Alice's task
    const bobTamper = await request(app)
      .patch(`/api/tasks/${t1.body.task.id}`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ status: 'Completed' });
    expect(bobTamper.status).toBe(403);

    // Stats reflect accurate counts
    const adminStats = await request(app)
      .get('/api/tasks/stats')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminStats.status).toBe(200);
    expect(adminStats.body.stats).toMatchObject({
      total: 1,
      pending: 0,
      inProgress: 1,
      completed: 0,
      completionRate: 0,
    });
  });

  it('supports admin editing, filtering, and deletion', async () => {
    const admin = await registerAndLogin('admin', 'admin@acme.dev', 'Admin');
    const member = await registerAndLogin('member', 'member@acme.dev', 'Member');

    const c1 = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'Write unit tests', priority: 'High', status: 'Pending', assignedTo: member.user.id });

    await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'Update README', priority: 'Low', status: 'Completed', assignedTo: member.user.id });

    const edit = await request(app)
      .patch(`/api/tasks/${c1.body.task.id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'Write API integration tests', status: 'Completed' });
    expect(edit.status).toBe(200);
    expect(edit.body.task.title).toBe('Write API integration tests');

    const filtered = await request(app)
      .get('/api/tasks?status=Completed&search=integration')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.tasks).toHaveLength(1);

    const del = await request(app)
      .delete(`/api/tasks/${c1.body.task.id}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(del.status).toBe(204);
  });
});
