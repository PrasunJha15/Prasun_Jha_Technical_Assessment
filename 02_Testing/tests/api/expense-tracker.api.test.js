import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createExpenseTrackerApp } from '../../app/server.js';

describe('ExpenseTracker v1.0.0 — REST API, Validation, Boundary & Auth Test Suite', () => {
  let app;

  beforeEach(() => {
    ({ app } = createExpenseTrackerApp({
      dbPath: ':memory:',
      jwtSecret: 'test-suite-secret',
    }));
  });

  async function registerUser(overrides = {}) {
    const payload = {
      name: 'Alice Tester',
      email: 'alice@ledger-qa.dev',
      password: 'Password123!',
      ...overrides,
    };
    const res = await request(app).post('/api/auth/register').send(payload);
    return res;
  }

  // TC-01: Health Check
  it('TC-01: GET /health returns 200 and application version', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', version: '1.0.0' });
  });

  // TC-02: Positive User Registration
  it('TC-02: POST /api/auth/register creates user and returns JWT without passwordHash', async () => {
    const res = await registerUser();
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user).toMatchObject({ name: 'Alice Tester', email: 'alice@ledger-qa.dev' });
    expect(res.body.user.password_hash).toBeUndefined();
  });

  // TC-03: Duplicate Email Registration (case-insensitive)
  it('TC-03: POST /api/auth/register rejects duplicate email regardless of case', async () => {
    await registerUser({ email: 'alice@ledger-qa.dev' });
    const dup = await registerUser({ email: 'ALICE@Ledger-QA.dev' });
    expect(dup.status).toBe(409);
    expect(dup.body.error).toMatch(/already exists/i);
  });

  // TC-04: Boundary & Input Validation on Registration
  it('TC-04: POST /api/auth/register rejects short password (<8 chars) and invalid email', async () => {
    const shortPass = await registerUser({ password: '1234567' });
    expect(shortPass.status).toBe(400);

    const badEmail = await registerUser({ email: 'not-an-email' });
    expect(badEmail.status).toBe(400);
  });

  // TC-05 & TC-06: Login Positive & Negative
  it('TC-05/06: POST /api/auth/login succeeds with valid credentials and rejects wrong password', async () => {
    await registerUser();
    const ok = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@ledger-qa.dev', password: 'Password123!' });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toBeTruthy();

    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@ledger-qa.dev', password: 'WrongPassword!' });
    expect(wrong.status).toBe(401);
  });

  // TC-07 & TC-08: Unauthenticated & Expired/Tampered JWT
  it('TC-07/08: Protected routes reject missing, malformed, and expired JWTs with 401', async () => {
    const noAuth = await request(app).get('/api/expenses');
    expect(noAuth.status).toBe(401);

    const badToken = await request(app)
      .get('/api/expenses')
      .set('Authorization', 'Bearer tampered.jwt.token');
    expect(badToken.status).toBe(401);

    const expiredToken = jwt.sign({ sub: 1, email: 'a@b.com', name: 'A' }, 'test-suite-secret', {
      expiresIn: -10,
    });
    const expiredRes = await request(app)
      .get('/api/expenses')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expiredRes.status).toBe(401);
  });

  // TC-09: Positive Create Expense & Boundary Precision
  it('TC-09: POST /api/expenses creates expense and rounds amount to 2 decimals', async () => {
    const { body: auth } = await registerUser();
    const res = await request(app)
      .post('/api/expenses')
      .set('Authorization', `Bearer ${auth.token}`)
      .send({
        title: 'Cloud Server Invoice',
        amount: 49.995,
        category: 'Utilities',
        date: '2026-12-10',
        notes: 'December billing',
      });

    expect(res.status).toBe(201);
    expect(res.body.expense).toMatchObject({
      title: 'Cloud Server Invoice',
      amount: 50,
      category: 'Utilities',
      date: '2026-12-10',
    });
  });

  // TC-10 & TC-11: Negative Expense Validation & Boundary Testing
  it('TC-10/11: POST /api/expenses rejects zero/negative/excessive amount, invalid calendar date, and unknown category', async () => {
    const { body: auth } = await registerUser();
    const h = { Authorization: `Bearer ${auth.token}` };

    const zero = await request(app).post('/api/expenses').set(h).send({
      title: 'Zero', amount: 0, category: 'Food', date: '2026-12-10',
    });
    expect(zero.status).toBe(400);

    const negative = await request(app).post('/api/expenses').set(h).send({
      title: 'Negative', amount: -5.5, category: 'Food', date: '2026-12-10',
    });
    expect(negative.status).toBe(400);

    const overMax = await request(app).post('/api/expenses').set(h).send({
      title: 'Too huge', amount: 1_000_000.01, category: 'Food', date: '2026-12-10',
    });
    expect(overMax.status).toBe(400);

    const leapDayInvalid = await request(app).post('/api/expenses').set(h).send({
      title: 'Invalid Date', amount: 12, category: 'Food', date: '2026-02-29',
    });
    expect(leapDayInvalid.status).toBe(400);

    const badCat = await request(app).post('/api/expenses').set(h).send({
      title: 'Bad Cat', amount: 12, category: 'Crypto', date: '2026-12-10',
    });
    expect(badCat.status).toBe(400);
  });

  // TC-12: Boundary Minimum Valid Amount (0.01) & Max Title Length (120)
  it('TC-12: POST /api/expenses accepts lower boundary 0.01 and 120-char title, rejects 121-char title', async () => {
    const { body: auth } = await registerUser();
    const h = { Authorization: `Bearer ${auth.token}` };

    const ok = await request(app).post('/api/expenses').set(h).send({
      title: 'A'.repeat(120),
      amount: 0.01,
      category: 'Other',
      date: '2026-12-01',
    });
    expect(ok.status).toBe(201);

    const tooLong = await request(app).post('/api/expenses').set(h).send({
      title: 'A'.repeat(121),
      amount: 0.01,
      category: 'Other',
      date: '2026-12-01',
    });
    expect(tooLong.status).toBe(400);
  });

  // TC-13: Filter Expenses by Category, Date Range, Amount Range & Search
  it('TC-13: GET /api/expenses filters accurately and calculates filtered total', async () => {
    const { body: auth } = await registerUser();
    const h = { Authorization: `Bearer ${auth.token}` };

    await request(app).post('/api/expenses').set(h).send({
      title: 'Metro Pass', amount: 30, category: 'Transport', date: '2026-12-01',
    });
    await request(app).post('/api/expenses').set(h).send({
      title: 'Team Espresso', amount: 14.5, category: 'Food', date: '2026-12-05',
    });
    await request(app).post('/api/expenses').set(h).send({
      title: 'Dinner Client', amount: 85.5, category: 'Food', date: '2026-12-15',
    });

    const foodRes = await request(app)
      .get('/api/expenses?category=Food&startDate=2026-12-01&endDate=2026-12-10')
      .set(h);
    expect(foodRes.status).toBe(200);
    expect(foodRes.body.count).toBe(1);
    expect(foodRes.body.total).toBe(14.5);
    expect(foodRes.body.expenses[0].title).toBe('Team Espresso');

    const searchRes = await request(app).get('/api/expenses?search=dinner').set(h);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.count).toBe(1);
    expect(searchRes.body.total).toBe(85.5);
  });

  // TC-14: Edit & Delete Expense (Positive)
  it('TC-14: PUT and DELETE /api/expenses/:id update and remove owned expense', async () => {
    const { body: auth } = await registerUser();
    const h = { Authorization: `Bearer ${auth.token}` };

    const created = await request(app).post('/api/expenses').set(h).send({
      title: 'Coffee', amount: 5, category: 'Food', date: '2026-12-10',
    });
    const id = created.body.expense.id;

    const updated = await request(app).put(`/api/expenses/${id}`).set(h).send({
      title: 'Specialty Coffee', amount: 6.25, category: 'Food', date: '2026-12-10', notes: 'Oat latte',
    });
    expect(updated.status).toBe(200);
    expect(updated.body.expense.title).toBe('Specialty Coffee');
    expect(updated.body.expense.amount).toBe(6.25);

    const del = await request(app).delete(`/api/expenses/${id}`).set(h);
    expect(del.status).toBe(204);

    const list = await request(app).get('/api/expenses').set(h);
    expect(list.body.count).toBe(0);
  });

  // TC-15: Authorization / IDOR Prevention (Cross-user access blocked)
  it('TC-15: User B cannot view, edit, or delete User A expenses (403 Forbidden)', async () => {
    const alice = await registerUser({ email: 'alice@ledger-qa.dev' });
    const bob = await registerUser({ name: 'Bob', email: 'bob@ledger-qa.dev' });

    const created = await request(app)
      .post('/api/expenses')
      .set('Authorization', `Bearer ${alice.body.token}`)
      .send({ title: 'Alice Secret', amount: 50, category: 'Other', date: '2026-12-10' });
    const expenseId = created.body.expense.id;

    const bobList = await request(app)
      .get('/api/expenses')
      .set('Authorization', `Bearer ${bob.body.token}`);
    expect(bobList.body.count).toBe(0);

    const bobEdit = await request(app)
      .put(`/api/expenses/${expenseId}`)
      .set('Authorization', `Bearer ${bob.body.token}`)
      .send({ title: 'Hacked', amount: 1, category: 'Other', date: '2026-12-10' });
    expect(bobEdit.status).toBe(403);

    const bobDelete = await request(app)
      .delete(`/api/expenses/${expenseId}`)
      .set('Authorization', `Bearer ${bob.body.token}`);
    expect(bobDelete.status).toBe(403);
  });

  // TC-16: Malformed JSON & Non-Existent IDs
  it('TC-16: Malformed JSON returns 400 and non-existent expense ID returns 404', async () => {
    const { body: auth } = await registerUser();
    const malformed = await request(app)
      .post('/api/expenses')
      .set('Authorization', `Bearer ${auth.token}`)
      .set('Content-Type', 'application/json')
      .send('{bad json');
    expect(malformed.status).toBe(400);

    const notFound = await request(app)
      .delete('/api/expenses/999999')
      .set('Authorization', `Bearer ${auth.token}`);
    expect(notFound.status).toBe(404);
  });
});
