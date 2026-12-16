import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite');

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const ALLOWED_CATEGORIES = ['Food', 'Transport', 'Utilities', 'Housing', 'Entertainment', 'Health', 'Other'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function createExpenseTrackerApp(options = {}) {
  const dbPath = options.dbPath ?? path.join(__dirname, 'data', 'expenses.db');
  const jwtSecret = options.jwtSecret ?? process.env.JWT_SECRET ?? 'dev-test-secret-change-in-prod';

  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      amount REAL NOT NULL,
      category TEXT NOT NULL,
      expense_date TEXT NOT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_expenses_user_date ON expenses(user_id, expense_date DESC);
  `);

  const app = express();
  app.use(express.json({ limit: '100kb' }));
  app.use(express.static(path.join(__dirname, 'public')));

  function authenticate(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const token = authHeader.slice(7).trim();
    try {
      const decoded = jwt.verify(token, jwtSecret);
      req.user = { id: decoded.sub, email: decoded.email, name: decoded.name };
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  }

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', version: '1.0.0' });
  });

  app.post('/api/auth/register', async (req, res) => {
    const { name, email, password } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
      return res.status(400).json({ error: 'Name must be between 2 and 80 characters' });
    }
    if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) {
      return res.status(400).json({ error: 'Valid email is required' });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 8 and 128 characters' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(normalizedEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = db
      .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
      .run(name.trim(), normalizedEmail, passwordHash);

    const user = { id: Number(result.lastInsertRowid), name: name.trim(), email: normalizedEmail };
    const token = jwt.sign({ sub: user.id, email: user.email, name: user.name }, jwtSecret, { expiresIn: '2h' });
    return res.status(201).json({ token, user });
  });

  app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const userRow = db
      .prepare('SELECT id, name, email, password_hash FROM users WHERE LOWER(email) = ?')
      .get(email.trim().toLowerCase());

    if (!userRow) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const valid = await bcrypt.compare(password, userRow.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = { id: userRow.id, name: userRow.name, email: userRow.email };
    const token = jwt.sign({ sub: user.id, email: user.email, name: user.name }, jwtSecret, { expiresIn: '2h' });
    return res.status(200).json({ token, user });
  });

  function validateExpensePayload(body) {
    const { title, amount, category, date, notes = '' } = body ?? {};
    if (typeof title !== 'string' || title.trim().length < 1 || title.trim().length > 120) {
      return { error: 'Title must be between 1 and 120 characters' };
    }
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
      return { error: 'Amount must be a finite number greater than 0 and at most 1,000,000' };
    }
    const roundedAmount = Math.round(amount * 100) / 100;
    if (typeof category !== 'string' || !ALLOWED_CATEGORIES.includes(category)) {
      return { error: `Category must be one of: ${ALLOWED_CATEGORIES.join(', ')}` };
    }
    if (!isValidIsoDate(date)) {
      return { error: 'Date must be a valid YYYY-MM-DD date' };
    }
    if (typeof notes !== 'string' || notes.length > 500) {
      return { error: 'Notes must be a string up to 500 characters' };
    }
    return {
      data: {
        title: title.trim(),
        amount: roundedAmount,
        category,
        date,
        notes: notes.trim(),
      },
    };
  }

  app.get('/api/expenses', authenticate, (req, res) => {
    const { category, startDate, endDate, minAmount, maxAmount, search } = req.query;
    const clauses = ['user_id = ?'];
    const params = [req.user.id];

    if (category) {
      if (!ALLOWED_CATEGORIES.includes(String(category))) {
        return res.status(400).json({ error: 'Invalid category filter' });
      }
      clauses.push('category = ?');
      params.push(String(category));
    }
    if (startDate) {
      if (!isValidIsoDate(String(startDate))) {
        return res.status(400).json({ error: 'Invalid startDate filter (expected YYYY-MM-DD)' });
      }
      clauses.push('expense_date >= ?');
      params.push(String(startDate));
    }
    if (endDate) {
      if (!isValidIsoDate(String(endDate))) {
        return res.status(400).json({ error: 'Invalid endDate filter (expected YYYY-MM-DD)' });
      }
      clauses.push('expense_date <= ?');
      params.push(String(endDate));
    }
    if (minAmount !== undefined && minAmount !== '') {
      const minVal = Number(minAmount);
      if (!Number.isFinite(minVal) || minVal < 0) {
        return res.status(400).json({ error: 'Invalid minAmount filter' });
      }
      clauses.push('amount >= ?');
      params.push(minVal);
    }
    if (maxAmount !== undefined && maxAmount !== '') {
      const maxVal = Number(maxAmount);
      if (!Number.isFinite(maxVal) || maxVal < 0) {
        return res.status(400).json({ error: 'Invalid maxAmount filter' });
      }
      clauses.push('amount <= ?');
      params.push(maxVal);
    }
    if (search) {
      clauses.push('(LOWER(title) LIKE ? OR LOWER(notes) LIKE ?)');
      const term = `%${String(search).trim().toLowerCase()}%`;
      params.push(term, term);
    }

    const rows = db
      .prepare(
        `SELECT id, user_id AS userId, title, amount, category, expense_date AS date, notes, created_at AS createdAt, updated_at AS updatedAt
         FROM expenses
         WHERE ${clauses.join(' AND ')}
         ORDER BY expense_date DESC, id DESC`
      )
      .all(...params);

    const total = Math.round(rows.reduce((sum, r) => sum + r.amount, 0) * 100) / 100;
    return res.json({ expenses: rows, total, count: rows.length });
  });

  app.post('/api/expenses', authenticate, (req, res) => {
    const parsed = validateExpensePayload(req.body);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }
    const { title, amount, category, date, notes } = parsed.data;
    const result = db
      .prepare('INSERT INTO expenses (user_id, title, amount, category, expense_date, notes) VALUES (?, ?, ?, ?, ?, ?)')
      .run(req.user.id, title, amount, category, date, notes);

    const created = db
      .prepare(
        'SELECT id, user_id AS userId, title, amount, category, expense_date AS date, notes, created_at AS createdAt, updated_at AS updatedAt FROM expenses WHERE id = ?'
      )
      .get(Number(result.lastInsertRowid));

    return res.status(201).json({ expense: created });
  });

  app.put('/api/expenses/:id', authenticate, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid expense ID' });
    }
    const existing = db.prepare('SELECT id, user_id FROM expenses WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    if (existing.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden: cannot edit another user\'s expense' });
    }

    const parsed = validateExpensePayload(req.body);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }
    const { title, amount, category, date, notes } = parsed.data;
    db.prepare(
      "UPDATE expenses SET title = ?, amount = ?, category = ?, expense_date = ?, notes = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(title, amount, category, date, notes, id);

    const updated = db
      .prepare(
        'SELECT id, user_id AS userId, title, amount, category, expense_date AS date, notes, created_at AS createdAt, updated_at AS updatedAt FROM expenses WHERE id = ?'
      )
      .get(id);
    return res.json({ expense: updated });
  });

  app.delete('/api/expenses/:id', authenticate, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid expense ID' });
    }
    const existing = db.prepare('SELECT id, user_id FROM expenses WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    if (existing.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden: cannot delete another user\'s expense' });
    }
    db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
    return res.status(204).send();
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'Malformed JSON payload' });
    }
    return res.status(500).json({ error: 'Internal server error' });
  });

  return { app, db };
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const port = Number(process.env.PORT ?? 4100);
  const { app } = createExpenseTrackerApp();
  app.listen(port, () => {
    console.log(`ExpenseTracker v1.0.0 listening on http://localhost:${port}`);
  });
}
