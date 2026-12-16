# Task 2: Software testing for ExpenseTracker v1.0.0

This folder holds the test specification, a runnable `ExpenseTracker v1.0.0` target application, automated API and browser tests, defect reports, and execution results.

## Folder contents

- [`TEST_CASES.md`](./TEST_CASES.md) lists 20 structured test cases covering positive, negative, boundary, REST API, authentication, authorization, and UI workflows.
- [`app/`](./app/) contains the self-contained `ExpenseTracker v1.0.0` server (Express, `node:sqlite`, and an HTML/JS UI).
- [`tests/api/expense-tracker.api.test.js`](./tests/api/expense-tracker.api.test.js) runs 13 automated Vitest and Supertest API specs covering `TC-01` through `TC-16`.
- [`tests/e2e/expense-tracker.e2e.test.js`](./tests/e2e/expense-tracker.e2e.test.js) runs a headless Chrome Playwright E2E and XSS test covering `TC-17` through `TC-19`.
- [`TEST_EXECUTION_REPORT.md`](./TEST_EXECUTION_REPORT.md) records the actual observed test pass/fail results.
- [`BUG_REPORT.md`](./BUG_REPORT.md) documents open findings and unavailable `v1.0.0` features with severity and priority.

## Setup and execution

```bash
cd 02_Testing
npm install
npm test          # Runs all API and Playwright E2E tests
npm run test:api  # Runs REST API tests only
npm run test:e2e  # Runs Playwright browser E2E tests only
npm start         # Starts ExpenseTracker v1.0.0 on http://localhost:4100
```

The E2E suite runs `playwright-core` with `channel: 'chrome'` by default; set `PW_CHANNEL=msedge` to run against Microsoft Edge.
