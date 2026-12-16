# Test execution report for ExpenseTracker v1.0.0

This report records the `npm test` run inside `02_Testing/` on `2026-12-17` at `00:26 IST` under Node.js `v26.15.0`, Vitest `v2.1.9`, Supertest `v7.0.0`, and `playwright-core` (headless Chrome).

## Execution summary

| Suite | File | Test cases covered | Executed | Passed | Failed | Duration |
|---|---|---|---:|---:|---:|---:|
| REST API and auth | [`tests/api/expense-tracker.api.test.js`](./tests/api/expense-tracker.api.test.js) | TC-01 to TC-16 | 13 | 13 | 0 | 992 ms |
| Playwright browser E2E | [`tests/e2e/expense-tracker.e2e.test.js`](./tests/e2e/expense-tracker.e2e.test.js) | TC-17, TC-18, TC-19 | 1 | 1 | 0 | 2074 ms |
| Scope check | [`TEST_CASES.md`](./TEST_CASES.md) | TC-20 | 1 | 1 | 0 | n/a |
| Total automated | | 19 automated TCs across 14 specs | 14 | 14 | 0 | 2.81 s |

## Detailed automated results

### API integration suite (13/13 passed)

- `TC-01`: `GET /health` returned `200` with `{"status":"ok","version":"1.0.0"}`.
- `TC-02`: `POST /api/auth/register` created the user, returned a JWT, and omitted `password_hash`.
- `TC-03`: `POST /api/auth/register` rejected duplicate emails regardless of casing (`409`).
- `TC-04`: `POST /api/auth/register` rejected a 7-character password and an invalid email (`400`).
- `TC-05/06`: `POST /api/auth/login` accepted valid credentials (`200`) and rejected a wrong password (`401`).
- `TC-07/08`: `GET /api/expenses` rejected missing, tampered, and expired JWTs (`401`).
- `TC-09`: `POST /api/expenses` stored the expense and rounded `49.995` to `50` (`201`).
- `TC-10/11`: `POST /api/expenses` rejected `0`, `-5.5`, `1000000.01`, `2026-02-29`, and invalid categories (`400`).
- `TC-12`: `POST /api/expenses` accepted lower boundary `0.01` with a 120-character title (`201`) and rejected a 121-character title (`400`).
- `TC-13`: `GET /api/expenses` filtered accurately by category, date range, and case-insensitive search.
- `TC-14`: `PUT` updated and `DELETE /api/expenses/:id` removed the owned expense.
- `TC-15`: Cross-user access was blocked (User B saw `0` items and received `403` on edit/delete of User A's expense).
- `TC-16`: Malformed JSON returned `400` and missing expense IDs returned `404`.

### Browser E2E suite (1/1 passed)

- `TC-17/18/19`: In headless Chrome, `"Priya Nair"` registered, stayed logged in across `page.reload()`, created two expenses (including an `<img src=x onerror=...>` XSS probe that rendered as escaped text without executing), filtered by `"Food"` (`$12.50`), reset filters (`$57.50`), edited `"Airport Taxi"` to `$50.00` (`$62.50`), and deleted `"Coffee"` to leave `$50.00`.

## Unavailable functionality and environment notes

A reference `ExpenseTracker v1.0.0` application is bundled in `app/` because no external ExpenseTracker project was provided. Password reset (`/api/auth/forgot-password`), CSV/PDF export, and login rate limiting are not implemented in `v1.0.0` (`TC-20`) and are logged in [`BUG_REPORT.md`](./BUG_REPORT.md). Static ESM imports of `node:sqlite` initially failed under Vite's resolver inside Vitest; loading `node:sqlite` via `createRequire(import.meta.url)('node:sqlite')` resolved compatibility under Node `v26.15.0`.
