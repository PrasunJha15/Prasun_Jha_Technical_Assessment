# Bug and observation report for ExpenseTracker v1.0.0

These findings come from running the test suite against `ExpenseTracker v1.0.0` on Windows 11, Node.js `v26.15.0`, Vitest `v2.1.9`, Supertest `v7.0.0`, and `playwright-core` (headless Chrome). No fabricated failures are included.

## Summary table

| Issue ID | Title | Severity | Priority | Status |
|---|---|---|---|---|
| BUG-01 | Password reset and CSV export unavailable in `v1.0.0` | Low | P3 | Open (out of scope in `v1.0.0`) |
| BUG-02 | `GET /api/expenses` allows `startDate > endDate` silently | Low | P3 | Open (enhancement) |
| BUG-03 | No rate limiting on `/api/auth/login` in standalone server | Medium | P2 | Open (hardening item) |

## Issue details

### BUG-01: Password reset and CSV export unavailable in v1.0.0

Rated Low severity and P3 priority in Auth and Reporting. Neither `/api/auth/forgot-password` nor CSV export exists in `ExpenseTracker v1.0.0`, so requests to those paths return `404` and no UI controls appear. Schedule both workflows for `v1.1.0`.

### BUG-02: Inverted date range returns an empty list silently

Rated Low severity and P3 priority in `GET /api/expenses`. When an authenticated user calls `GET /api/expenses?startDate=2026-12-31&endDate=2026-12-01`, the SQL predicate `expense_date >= '2026-12-31' AND expense_date <= '2026-12-01'` matches zero rows and returns `200 OK` with `{"expenses":[],"total":0,"count":0}` instead of warning the caller. Rejecting `startDate > endDate` with `400 Bad Request` and showing an inline UI hint fixes the ambiguity.

### BUG-03: No rate limiting on login attempts

Rated Medium severity and P2 priority in `app/server.js`. Sending more than 20 consecutive `POST /api/auth/login` requests with bad passwords returns `401 Unauthorized` on every attempt without throttling. Add `express-rate-limit` on `/api/auth/*` (for example, 10 attempts per 15 minutes) before public deployment.
