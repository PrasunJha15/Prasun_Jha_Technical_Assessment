# Test Execution Report — ExpenseTracker v1.0.0

**Application Under Test:** `ExpenseTracker v1.0.0` (`02_Testing/app/server.js` + `public/index.html`)  
**Execution Date:** 2026-12-16 23:05 IST  
**Runtime:** Node.js `v26.15.0` | Vitest `v2.1.9` | Supertest `v7.0.0` | `playwright-core` (Headless Chrome)  
**Command Executed:** `npm test` (inside `02_Testing/`)

---

## Execution Summary

| Suite | File | Test Cases Covered | Executed | Passed | Failed | Duration |
|---|---|---|---:|---:|---:|---:|
| **REST API & Auth/Authz** | [`tests/api/expense-tracker.api.test.js`](./tests/api/expense-tracker.api.test.js) | TC-01 through TC-16 | 13 | 13 | 0 | 992 ms |
| **Playwright Browser E2E** | [`tests/e2e/expense-tracker.e2e.test.js`](./tests/e2e/expense-tracker.e2e.test.js) | TC-17, TC-18, TC-19 | 1 | 1 | 0 | 2102 ms |
| **Manual / Scope Verification** | [`TEST_CASES.md`](./TEST_CASES.md) | TC-20 (Unavailable features) | 1 | 1 (documented) | 0 | — |
| **Total Automated** | | **19 automated TCs across 14 specs** | **14** | **14** | **0** | **2.86 s** |

---

## Detailed Automated Results

### 1. API Integration Suite (`tests/api/expense-tracker.api.test.js`) — 13/13 Passed
- `TC-01`: `GET /health` returns `200` and `{"status":"ok","version":"1.0.0"}` — **PASS**
- `TC-02`: `POST /api/auth/register` creates user and returns JWT without `password_hash` — **PASS**
- `TC-03`: `POST /api/auth/register` rejects duplicate email regardless of case (`409`) — **PASS**
- `TC-04`: `POST /api/auth/register` rejects `<8` char password and invalid email (`400`) — **PASS**
- `TC-05/06`: `POST /api/auth/login` succeeds on valid credentials (`200`) and rejects wrong password (`401`) — **PASS**
- `TC-07/08`: Protected routes reject missing, tampered, and expired JWTs (`401`) — **PASS**
- `TC-09`: `POST /api/expenses` creates expense and rounds `49.995` to `50` (`201`) — **PASS**
- `TC-10/11`: `POST /api/expenses` rejects `0`, `-5.5`, `1000000.01`, `2026-02-29`, and invalid category (`400`) — **PASS**
- `TC-12`: `POST /api/expenses` accepts lower boundary `0.01` & 120-char title, rejects 121-char title — **PASS**
- `TC-13`: `GET /api/expenses` filters by category, date range, and case-insensitive search with accurate totals — **PASS**
- `TC-14`: `PUT` and `DELETE /api/expenses/:id` update and remove owned expense — **PASS**
- `TC-15`: Cross-user access blocked (User B gets `0` items on list and `403` on edit/delete of User A's expense) — **PASS**
- `TC-16`: Malformed JSON returns `400` and non-existent ID returns `404` — **PASS**

### 2. Browser E2E Suite (`tests/e2e/expense-tracker.e2e.test.js`) — 1/1 Passed
- `TC-17/18/19`: Headless Chrome flow registered `"Priya Nair"`, verified `localStorage` persistence across `page.reload()`, created two expenses (including an `<img src=x onerror=...>` XSS probe), verified XSS did not execute and rendered as escaped text, filtered by `"Food"` (`$12.50`), reset filters (`$57.50`), edited `"Airport Taxi"` to `$50.00` (`$62.50`), and deleted `"Coffee"` leaving `$50.00` — **PASS**

---

## Unavailable Functionality & Environment Notes
1. **No External ExpenseTracker Repo Provided:** A self-contained `ExpenseTracker v1.0.0` Express + SQLite application is bundled in `app/` so all tests run deterministically offline without mocking HTTP endpoints.
2. **Unavailable Features (`TC-20`):** Password recovery (`/api/auth/forgot-password`), CSV/PDF export, and login rate-limiting are not implemented in `v1.0.0` and are logged in [`BUG_REPORT.md`](./BUG_REPORT.md).
3. **Vitest + `node:sqlite` Compatibility Note:** During initial test setup, Vite's module resolver failed on static `import { DatabaseSync } from 'node:sqlite'`. Switching to `createRequire(import.meta.url)('node:sqlite')` in `app/server.js` resolved the issue cleanly under Node `v26.15.0`.
