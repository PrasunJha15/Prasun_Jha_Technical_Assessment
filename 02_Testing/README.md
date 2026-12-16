# Task 2 — Software Testing (ExpenseTracker v1.0.0)

## Structure
- [`TEST_CASES.md`](./TEST_CASES.md) — 20 structured test cases covering positive, negative, boundary, REST API, auth/authz, and E2E UI flows.
- [`app/`](./app/) — Self-contained reference `ExpenseTracker v1.0.0` (Express + Node `node:sqlite` + responsive HTML/JS UI).
- [`tests/api/expense-tracker.api.test.js`](./tests/api/expense-tracker.api.test.js) — Automated Vitest + Supertest API & security tests (13 test specs covering TC-01..TC-16).
- [`tests/e2e/expense-tracker.e2e.test.js`](./tests/e2e/expense-tracker.e2e.test.js) — Automated Playwright Headless Chrome E2E & XSS test (TC-17..TC-19).
- [`TEST_EXECUTION_REPORT.md`](./TEST_EXECUTION_REPORT.md) — Actual recorded test run results.
- [`BUG_REPORT.md`](./BUG_REPORT.md) — Documented defects and unavailable features with severity/priority.

## Setup & Execution

```bash
cd 02_Testing
npm install
npm test          # Runs all API + Playwright E2E tests
npm run test:api  # Runs only REST API tests
npm run test:e2e  # Runs only Playwright browser E2E tests
npm start         # Launches ExpenseTracker v1.0.0 on http://localhost:4100
```

> **Browser requirement for E2E:** Uses `playwright-core` with `channel: 'chrome'` by default (override via `PW_CHANNEL=msedge` if using Microsoft Edge).
