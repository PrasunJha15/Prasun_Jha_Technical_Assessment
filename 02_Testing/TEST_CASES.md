# Task 2 — ExpenseTracker Test Case Specification

**Target Application:** ExpenseTracker `v1.0.0` (Node.js + Express + SQLite + Web UI)  
**Scope:** User Registration, Login, JWT Auth/Authz, Expense CRUD, Filtering, Input Validation, Boundary Conditions, and E2E Browser Workflows.

---

## Test Case Matrix (20 Test Cases)

| ID | Category | Test Title | Preconditions | Input / Steps | Expected Result | Automated? |
|---|---|---|---|---|---|---|
| **TC-01** | Smoke / API | Health endpoint returns version | Server running | `GET /health` | `200 OK`, `{"status":"ok","version":"1.0.0"}` | Yes (`api.test.js`) |
| **TC-02** | Auth (Positive) | Register new user | Email not registered | `POST /api/auth/register` with valid name, email, 8+ char password | `201 Created`, JWT returned, `password_hash` omitted | Yes (`api.test.js`) |
| **TC-03** | Auth (Negative) | Reject duplicate email case-insensitively | `alice@example.com` exists | `POST /api/auth/register` with `ALICE@Example.com` | `409 Conflict`, error message indicates duplicate email | Yes (`api.test.js`) |
| **TC-04** | Validation / Boundary | Registration field bounds | None | Register with 7-char password; register with `"not-an-email"` | `400 Bad Request` on both attempts | Yes (`api.test.js`) |
| **TC-05** | Auth (Positive) | Login with valid credentials | Registered user exists | `POST /api/auth/login` with matching email & password | `200 OK`, valid JWT + user metadata | Yes (`api.test.js`) |
| **TC-06** | Auth (Negative) | Login with wrong password | Registered user exists | `POST /api/auth/login` with wrong password | `401 Unauthorized`, generic credential error | Yes (`api.test.js`) |
| **TC-07** | Security / Auth | Unauthenticated access blocked | None | `GET /api/expenses` with no `Authorization` header | `401 Unauthorized` | Yes (`api.test.js`) |
| **TC-08** | Security / Auth | Tampered & expired JWT rejected | Signed expired token | `GET /api/expenses` with tampered token & expired token | `401 Unauthorized` for both | Yes (`api.test.js`) |
| **TC-09** | CRUD (Positive) | Create expense & currency rounding | Authenticated user | `POST /api/expenses` with `amount: 49.995`, valid category & date | `201 Created`, stored `amount` rounded to `50` | Yes (`api.test.js`) |
| **TC-10** | Validation (Negative) | Reject invalid amounts & categories | Authenticated user | `POST /api/expenses` with `amount: 0`, `-5.5`, `1000000.01`, category `"Crypto"` | `400 Bad Request` for each invalid payload | Yes (`api.test.js`) |
| **TC-11** | Validation (Negative) | Reject invalid calendar date | Authenticated user | `POST /api/expenses` with `date: "2026-02-29"` (non-leap year) | `400 Bad Request`, invalid ISO date message | Yes (`api.test.js`) |
| **TC-12** | Boundary | Minimum amount (`0.01`) & title length (`120` vs `121`) | Authenticated user | Create with 120-char title & `0.01`, then 121-char title | `201 Created` for 120 chars; `400 Bad Request` for 121 chars | Yes (`api.test.js`) |
| **TC-13** | Filtering (Positive) | Filter by category, date range, and search | 3 expenses across categories/dates | `GET /api/expenses?category=Food&startDate=...&endDate=...`, and `?search=dinner` | Matching subset returned with accurate filtered `total` & `count` | Yes (`api.test.js`) |
| **TC-14** | CRUD (Positive) | Edit and delete owned expense | Expense created by User A | `PUT /api/expenses/:id` then `DELETE /api/expenses/:id` | `200 OK` with updated values; `204 No Content`; list count becomes 0 | Yes (`api.test.js`) |
| **TC-15** | Authorization (IDOR) | Block cross-user view/edit/delete | User A owns expense, User B logged in | User B calls `GET /api/expenses`, `PUT /api/expenses/:id`, `DELETE /api/expenses/:id` | List returns 0 items; `PUT` & `DELETE` return `403 Forbidden` | Yes (`api.test.js`) |
| **TC-16** | Robustness (Negative) | Malformed JSON & missing resource ID | Authenticated user | `POST` `{bad json`; `DELETE /api/expenses/999999` | `400 Bad Request` on malformed JSON; `404 Not Found` on missing ID | Yes (`api.test.js`) |
| **TC-17** | UI / E2E | Browser registration & session persistence | Fresh browser context | Open app, switch to Register, submit form, reload page | Dashboard loads, greeting shows user name, remains logged in after reload | Yes (Playwright E2E) |
| **TC-18** | UI / E2E | Browser add, filter, edit, and delete expense | Logged-in browser session | Add 2 expenses, filter by category, edit 1st, delete 2nd | Table & `$ Total` update accurately in DOM after each action | Yes (Playwright E2E) |
| **TC-19** | Security (XSS) | Escape HTML/script tags in expense title | Logged-in browser session | Create expense titled `<img src=x onerror=alert(1)>` | Rendered as literal text in table cell; no script executes | Manual / E2E check |
| **TC-20** | Out-of-Scope / Gap | Password reset & CSV export availability | App v1.0.0 running | Inspect UI and API routes for `/api/auth/forgot-password` and CSV export | Not available in v1.0.0 (documented as unavailable functionality) | Verified |

---

## Testing Strategy Summary
- **Test Pyramid:**
  - *Unit & Integration API Layer (Vitest + Supertest + in-memory SQLite):* Fast, deterministic isolation per test (`beforeEach` fresh `:memory:` DB). Covers auth, validation, boundary values, filtering math, and IDOR security.
  - *End-to-End Browser Layer (Playwright Chromium):* Verifies real DOM rendering, `localStorage` session persistence, form submission, filtering, and CRUD against a live server.
- **Data Isolation:** Each automated API test runs against an ephemeral `:memory:` SQLite instance; E2E tests use an isolated temporary database file cleaned up on exit.
