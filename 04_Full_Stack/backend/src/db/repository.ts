import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Pool } from 'pg';
import type { PublicUser, TaskPriority, TaskRecord, TaskStatus, UserRecord, UserRole } from '../types/index.js';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (path: string) => {
    exec: (sql: string) => void;
    prepare: (sql: string) => {
      get: (...params: unknown[]) => Record<string, unknown> | undefined;
      all: (...params: unknown[]) => Array<Record<string, unknown>>;
      run: (...params: unknown[]) => { lastInsertRowid: number | bigint; changes: number };
    };
    close: () => void;
  };
};

export interface CreateTaskInput {
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  assignedTo: number | null;
  createdBy: number;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
  assignedTo?: number | null;
}

export interface TaskFilter {
  status?: TaskStatus;
  priority?: TaskPriority;
  assignedTo?: number;
  search?: string;
}

export interface DataStore {
  init(): Promise<void>;
  close(): Promise<void>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: number): Promise<PublicUser | null>;
  listUsers(): Promise<PublicUser[]>;
  createUser(input: { name: string; email: string; passwordHash: string; role: UserRole }): Promise<PublicUser>;
  listTasks(filter?: TaskFilter): Promise<TaskRecord[]>;
  findTaskById(id: number): Promise<TaskRecord | null>;
  createTask(input: CreateTaskInput): Promise<TaskRecord>;
  updateTask(id: number, input: UpdateTaskInput): Promise<TaskRecord | null>;
  deleteTask(id: number): Promise<boolean>;
}

const TASK_SELECT_SQL = `
  SELECT
    t.task_id AS id,
    t.title,
    t.description,
    t.status,
    t.priority,
    t.due_date AS dueDate,
    t.assigned_to AS assignedTo,
    assignee.name AS assigneeName,
    assignee.email AS assigneeEmail,
    t.created_by AS createdBy,
    creator.name AS creatorName,
    t.created_at AS createdAt,
    t.updated_at AS updatedAt
  FROM tasks t
  LEFT JOIN users assignee ON assignee.user_id = t.assigned_to
  JOIN users creator ON creator.user_id = t.created_by
`;

function mapUserRow(row: Record<string, unknown>): UserRecord {
  return {
    id: Number(row.id),
    name: String(row.name),
    email: String(row.email),
    passwordHash: String(row.passwordHash),
    role: row.role as UserRole,
    createdAt: String(row.createdAt),
  };
}

function mapPublicUserRow(row: Record<string, unknown>): PublicUser {
  return {
    id: Number(row.id),
    name: String(row.name),
    email: String(row.email),
    role: row.role as UserRole,
    createdAt: String(row.createdAt),
  };
}

function mapTaskRow(row: Record<string, unknown>): TaskRecord {
  return {
    id: Number(row.id),
    title: String(row.title),
    description: String(row.description ?? ''),
    status: row.status as TaskStatus,
    priority: row.priority as TaskPriority,
    dueDate: row.dueDate ? String(row.dueDate).slice(0, 10) : null,
    assignedTo: row.assignedTo !== null && row.assignedTo !== undefined ? Number(row.assignedTo) : null,
    assigneeName: row.assigneeName ? String(row.assigneeName) : null,
    assigneeEmail: row.assigneeEmail ? String(row.assigneeEmail) : null,
    createdBy: Number(row.createdBy),
    creatorName: String(row.creatorName),
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
  };
}

export class SqliteDataStore implements DataStore {
  private db: InstanceType<typeof DatabaseSync>;

  constructor(private readonly dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
  }

  async init(): Promise<void> {
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS users (
        user_id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower ON users (LOWER(email));

      CREATE TABLE IF NOT EXISTS tasks (
        task_id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Completed')),
        priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High')),
        due_date TEXT,
        assigned_to INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
        created_by INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON tasks (assigned_to);
      CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks (status);
    `);
  }

  async close(): Promise<void> {
    this.db.close();
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const row = this.db
      .prepare(
        'SELECT user_id AS id, name, email, password_hash AS passwordHash, role, created_at AS createdAt FROM users WHERE LOWER(email) = ?'
      )
      .get(email.trim().toLowerCase());
    return row ? mapUserRow(row) : null;
  }

  async findUserById(id: number): Promise<PublicUser | null> {
    const row = this.db
      .prepare('SELECT user_id AS id, name, email, role, created_at AS createdAt FROM users WHERE user_id = ?')
      .get(id);
    return row ? mapPublicUserRow(row) : null;
  }

  async listUsers(): Promise<PublicUser[]> {
    const rows = this.db
      .prepare('SELECT user_id AS id, name, email, role, created_at AS createdAt FROM users ORDER BY name ASC')
      .all();
    return rows.map(mapPublicUserRow);
  }

  async createUser(input: { name: string; email: string; passwordHash: string; role: UserRole }): Promise<PublicUser> {
    const res = this.db
      .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run(input.name, input.email.toLowerCase(), input.passwordHash, input.role);
    const created = await this.findUserById(Number(res.lastInsertRowid));
    if (!created) throw new Error('Failed to load created user');
    return created;
  }

  async listTasks(filter: TaskFilter = {}): Promise<TaskRecord[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (filter.status) {
      clauses.push('t.status = ?');
      params.push(filter.status);
    }
    if (filter.priority) {
      clauses.push('t.priority = ?');
      params.push(filter.priority);
    }
    if (filter.assignedTo !== undefined) {
      clauses.push('t.assigned_to = ?');
      params.push(filter.assignedTo);
    }
    if (filter.search) {
      clauses.push('(LOWER(t.title) LIKE ? OR LOWER(t.description) LIKE ?)');
      const term = `%${filter.search.trim().toLowerCase()}%`;
      params.push(term, term);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`${TASK_SELECT_SQL} ${whereSql} ORDER BY t.updated_at DESC, t.task_id DESC`)
      .all(...params);
    return rows.map(mapTaskRow);
  }

  async findTaskById(id: number): Promise<TaskRecord | null> {
    const row = this.db.prepare(`${TASK_SELECT_SQL} WHERE t.task_id = ?`).get(id);
    return row ? mapTaskRow(row) : null;
  }

  async createTask(input: CreateTaskInput): Promise<TaskRecord> {
    const res = this.db
      .prepare(
        'INSERT INTO tasks (title, description, status, priority, due_date, assigned_to, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        input.title,
        input.description,
        input.status,
        input.priority,
        input.dueDate,
        input.assignedTo,
        input.createdBy
      );
    const created = await this.findTaskById(Number(res.lastInsertRowid));
    if (!created) throw new Error('Failed to load created task');
    return created;
  }

  async updateTask(id: number, input: UpdateTaskInput): Promise<TaskRecord | null> {
    const sets: string[] = [];
    const params: unknown[] = [];

    if (input.title !== undefined) {
      sets.push('title = ?');
      params.push(input.title);
    }
    if (input.description !== undefined) {
      sets.push('description = ?');
      params.push(input.description);
    }
    if (input.status !== undefined) {
      sets.push('status = ?');
      params.push(input.status);
    }
    if (input.priority !== undefined) {
      sets.push('priority = ?');
      params.push(input.priority);
    }
    if (input.dueDate !== undefined) {
      sets.push('due_date = ?');
      params.push(input.dueDate);
    }
    if (input.assignedTo !== undefined) {
      sets.push('assigned_to = ?');
      params.push(input.assignedTo);
    }

    if (sets.length === 0) return this.findTaskById(id);

    sets.push("updated_at = datetime('now')");
    params.push(id);

    const res = this.db.prepare(`UPDATE tasks SET ${sets.join(', ')} WHERE task_id = ?`).run(...params);
    if (res.changes === 0) return null;
    return this.findTaskById(id);
  }

  async deleteTask(id: number): Promise<boolean> {
    const res = this.db.prepare('DELETE FROM tasks WHERE task_id = ?').run(id);
    return res.changes > 0;
  }
}

export class PostgresDataStore implements DataStore {
  private pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
  }

  async init(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        user_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower ON users (LOWER(email));

      CREATE TABLE IF NOT EXISTS tasks (
        task_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Completed')),
        priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High')),
        due_date DATE,
        assigned_to BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
        created_by BIGINT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON tasks (assigned_to);
      CREATE INDEX IF NOT EXISTS idx_tasks_status_priority ON tasks (status, priority);
    `);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const { rows } = await this.pool.query(
      'SELECT user_id AS id, name, email, password_hash AS "passwordHash", role, created_at AS "createdAt" FROM users WHERE LOWER(email) = $1',
      [email.trim().toLowerCase()]
    );
    return rows[0] ? mapUserRow(rows[0]) : null;
  }

  async findUserById(id: number): Promise<PublicUser | null> {
    const { rows } = await this.pool.query(
      'SELECT user_id AS id, name, email, role, created_at AS "createdAt" FROM users WHERE user_id = $1',
      [id]
    );
    return rows[0] ? mapPublicUserRow(rows[0]) : null;
  }

  async listUsers(): Promise<PublicUser[]> {
    const { rows } = await this.pool.query(
      'SELECT user_id AS id, name, email, role, created_at AS "createdAt" FROM users ORDER BY name ASC'
    );
    return rows.map(mapPublicUserRow);
  }

  async createUser(input: { name: string; email: string; passwordHash: string; role: UserRole }): Promise<PublicUser> {
    const { rows } = await this.pool.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING user_id AS id, name, email, role, created_at AS "createdAt"',
      [input.name, input.email.toLowerCase(), input.passwordHash, input.role]
    );
    return mapPublicUserRow(rows[0]);
  }

  async listTasks(filter: TaskFilter = {}): Promise<TaskRecord[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (filter.status) {
      params.push(filter.status);
      clauses.push(`t.status = $${params.length}`);
    }
    if (filter.priority) {
      params.push(filter.priority);
      clauses.push(`t.priority = $${params.length}`);
    }
    if (filter.assignedTo !== undefined) {
      params.push(filter.assignedTo);
      clauses.push(`t.assigned_to = $${params.length}`);
    }
    if (filter.search) {
      params.push(`%${filter.search.trim().toLowerCase()}%`);
      clauses.push(`(LOWER(t.title) LIKE $${params.length} OR LOWER(t.description) LIKE $${params.length})`);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const pgSelect = TASK_SELECT_SQL
      .replace('due_date AS dueDate', 'due_date AS "dueDate"')
      .replace('assigned_to AS assignedTo', 'assigned_to AS "assignedTo"')
      .replace('assignee.name AS assigneeName', 'assignee.name AS "assigneeName"')
      .replace('assignee.email AS assigneeEmail', 'assignee.email AS "assigneeEmail"')
      .replace('created_by AS createdBy', 'created_by AS "createdBy"')
      .replace('creator.name AS creatorName', 'creator.name AS "creatorName"')
      .replace('created_at AS createdAt', 'created_at AS "createdAt"')
      .replace('updated_at AS updatedAt', 'updated_at AS "updatedAt"');

    const { rows } = await this.pool.query(`${pgSelect} ${whereSql} ORDER BY t.updated_at DESC, t.task_id DESC`, params);
    return rows.map(mapTaskRow);
  }

  async findTaskById(id: number): Promise<TaskRecord | null> {
    const pgSelect = TASK_SELECT_SQL
      .replace('due_date AS dueDate', 'due_date AS "dueDate"')
      .replace('assigned_to AS assignedTo', 'assigned_to AS "assignedTo"')
      .replace('assignee.name AS assigneeName', 'assignee.name AS "assigneeName"')
      .replace('assignee.email AS assigneeEmail', 'assignee.email AS "assigneeEmail"')
      .replace('created_by AS createdBy', 'created_by AS "createdBy"')
      .replace('creator.name AS creatorName', 'creator.name AS "creatorName"')
      .replace('created_at AS createdAt', 'created_at AS "createdAt"')
      .replace('updated_at AS updatedAt', 'updated_at AS "updatedAt"');
    const { rows } = await this.pool.query(`${pgSelect} WHERE t.task_id = $1`, [id]);
    return rows[0] ? mapTaskRow(rows[0]) : null;
  }

  async createTask(input: CreateTaskInput): Promise<TaskRecord> {
    const { rows } = await this.pool.query(
      'INSERT INTO tasks (title, description, status, priority, due_date, assigned_to, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING task_id',
      [input.title, input.description, input.status, input.priority, input.dueDate, input.assignedTo, input.createdBy]
    );
    const created = await this.findTaskById(Number(rows[0].task_id));
    if (!created) throw new Error('Failed to load created task');
    return created;
  }

  async updateTask(id: number, input: UpdateTaskInput): Promise<TaskRecord | null> {
    const sets: string[] = [];
    const params: unknown[] = [];

    if (input.title !== undefined) {
      params.push(input.title);
      sets.push(`title = $${params.length}`);
    }
    if (input.description !== undefined) {
      params.push(input.description);
      sets.push(`description = $${params.length}`);
    }
    if (input.status !== undefined) {
      params.push(input.status);
      sets.push(`status = $${params.length}`);
    }
    if (input.priority !== undefined) {
      params.push(input.priority);
      sets.push(`priority = $${params.length}`);
    }
    if (input.dueDate !== undefined) {
      params.push(input.dueDate);
      sets.push(`due_date = $${params.length}`);
    }
    if (input.assignedTo !== undefined) {
      params.push(input.assignedTo);
      sets.push(`assigned_to = $${params.length}`);
    }

    if (sets.length === 0) return this.findTaskById(id);

    sets.push('updated_at = now()');
    params.push(id);
    const { rowCount } = await this.pool.query(
      `UPDATE tasks SET ${sets.join(', ')} WHERE task_id = $${params.length}`,
      params
    );
    if (!rowCount) return null;
    return this.findTaskById(id);
  }

  async deleteTask(id: number): Promise<boolean> {
    const { rowCount } = await this.pool.query('DELETE FROM tasks WHERE task_id = $1', [id]);
    return (rowCount ?? 0) > 0;
  }
}
