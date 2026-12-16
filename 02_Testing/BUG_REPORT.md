# Bug & Observation Report — ExpenseTracker v1.0.0

**Tested Version:** `ExpenseTracker v1.0.0`  
**Environment:** Windows 11, Node.js `v26.15.0`, Vitest `v2.1.9`, Supertest `v7.0.0`, Playwright Core (Headless Chrome)

> No fabricated failures are included. Below are the genuine findings and unavailable features observed while testing `v1.0.0`.

---

## Findings & Observations

| Bug / Issue ID | Title | Severity | Priority | Status |
|---|---|---|---|---|
| **BUG-01** | Password Reset & CSV Export features unavailable in `v1.0.0` | Low | P3 | Open (Deferred / Out of Scope in v1.0.0) |
| **BUG-02** | `GET /api/expenses` does not enforce `startDate <= endDate` validation | Low | P3 | Open (Enhancement) |
| **BUG-03** | Client login/register submits over unencrypted HTTP in local mode (no TLS/rate-limiter) | Medium | P2 | Open (Deployment hardening item) |

---

### BUG-01 — Unavailable Functionality: Password Reset & CSV Export
- **Severity:** Low | **Priority:** P3 | **Component:** Auth & Reporting
- **Description:** Neither `/api/auth/forgot-password` nor expense CSV export is implemented in `ExpenseTracker v1.0.0`.
- **Expected:** Users who forget passwords can trigger a reset flow; users can export filtered expenses to CSV.
- **Actual:** `404` / no UI controls present for these workflows.
- **Recommendation:** Documented as unavailable in `v1.0.0`; schedule for `v1.1.0`.

### BUG-02 — Inverted Date Range (`startDate > endDate`) Returns Empty Set Silently
- **Severity:** Low | **Priority:** P3 | **Component:** `GET /api/expenses`
- **Steps to Reproduce:**
  1. Authenticate as a valid user with existing expenses.
  2. Call `GET /api/expenses?startDate=2026-12-31&endDate=2026-12-01`.
- **Expected:** Either `400 Bad Request` (`startDate must be <= endDate`) or clear UI validation warning.
- **Actual:** Server returns `200 OK` with `{"expenses": [], "total": 0, "count": 0}` because `expense_date >= '2026-12-31' AND expense_date <= '2026-12-01'` matches zero rows.
- **Recommendation:** Add server-side validation rejecting `startDate > endDate` with `400 Bad Request` and show inline hint in the filter form.

### BUG-03 — No Rate Limiting on `/api/auth/login` in Standalone App
- **Severity:** Medium | **Priority:** P2 | **Component:** Authentication API (`app/server.js`)
- **Steps to Reproduce:**
  1. Send >20 consecutive `POST /api/auth/login` requests with wrong passwords.
- **Expected:** `429 Too Many Requests` after threshold (e.g., 10 attempts / 15 min) to mitigate brute-force guessing.
- **Actual:** All attempts return `401 Unauthorized` without throttling.
- **Recommendation:** Add `express-rate-limit` on `/api/auth/*` before production deployment.
