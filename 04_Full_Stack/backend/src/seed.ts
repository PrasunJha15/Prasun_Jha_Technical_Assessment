import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { createConfiguredStore } from './db/config.js';

async function seed() {
  const store = createConfiguredStore();
  await store.init();

  const ensureUser = async (name: string, email: string, password: string, role: 'admin' | 'member') => {
    const existing = await store.findUserByEmail(email);
    if (existing) {
      return { id: existing.id, name: existing.name, email: existing.email, role: existing.role };
    }
    const passwordHash = await bcrypt.hash(password, 10);
    return store.createUser({ name, email, passwordHash, role });
  };

  const admin = await ensureUser('Ananya Sharma', 'admin@taskpulse.dev', 'Admin123!', 'admin');
  const member1 = await ensureUser('Rohan Verma', 'rohan@taskpulse.dev', 'Member123!', 'member');
  const member2 = await ensureUser('Meera Iyer', 'meera@taskpulse.dev', 'Member123!', 'member');

  const existingTasks = await store.listTasks({});
  if (existingTasks.length === 0) {
    await store.createTask({
      title: 'Finalize Q4 authentication audit',
      description: 'Verify JWT rotation, password hashing rounds, and role guard coverage.',
      status: 'Completed',
      priority: 'High',
      dueDate: '2026-12-18',
      assignedTo: member1.id,
      createdBy: admin.id,
    });
    await store.createTask({
      title: 'Implement responsive sprint board filters',
      description: 'Allow team members to filter tasks by status, priority, and keyword.',
      status: 'In Progress',
      priority: 'High',
      dueDate: '2026-12-21',
      assignedTo: member1.id,
      createdBy: admin.id,
    });
    await store.createTask({
      title: 'Prepare release checklist & API docs',
      description: 'Document endpoints, status codes, and PostgreSQL schema migration steps.',
      status: 'Pending',
      priority: 'Medium',
      dueDate: '2026-12-24',
      assignedTo: member2.id,
      createdBy: admin.id,
    });
  }

  console.log('Seed complete. Demo accounts:');
  console.log('  Admin:  admin@taskpulse.dev / Admin123!');
  console.log('  Member: rohan@taskpulse.dev / Member123!');
  console.log('  Member: meera@taskpulse.dev / Member123!');
  await store.close();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
