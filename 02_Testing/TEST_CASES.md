# Task 2: ExpenseTracker test case specification

These test cases target `ExpenseTracker v1.0.0` (Node.js, Express, SQLite, and its web UI) across registration, login, JWT authentication, expense CRUD, filtering, input validation, boundary limits, and browser E2E flows.

## Test case matrix

| ID | Category | Test title | Preconditions | Input or steps | Expected result | Automated |
|---|---|---|---|---|---|---|
| TC-01 | Smoke API | Health endpoint returns version | Server running | `GET /health` | `200 OK` with `{"status":"ok","version":"1.0.0"}` | Yes (`api.test.js`) |
| TC-02 | Auth positive | Register new user | Email not registered | `POST /api/auth/register` with valid name, email, and 8+ char password | `201 Created`, JWT returned, `password_hash` omitted | Yes (`api.test.js`) |
| TC-03 | Auth negative | Reject duplicate email case-insensitively | `alice@ledger-qa.dev` exists | `POST /api/auth/register` with `ALICE@Ledger-QA.dev` | `409 Conflict` with duplicate email error | Yes (`api.test.js`) |
| TC-04 | Boundary validation | Registration field bounds | None | Register with 7-char password; register with `"not-an-email"` | `400 Bad Request` on both attempts | Yes (`api.test.js`) |
| TC-05 | Auth positive | Login with valid credentials | Registered user exists | `POST /api/auth/login` with matching email and password | `200 OK` with JWT and user metadata | Yes (`api.test.js`) |
| TC-06 | Auth negative | Login with wrong password | Registered user exists | `POST /api/auth/login` with wrong password | `401 Unauthorized` with generic credential error | Yes (`api.test.js`) |
| TC-07 | Auth security | Unauthenticated access blocked | None | `GET /api/expenses` without `Authorization` header | `401 Unauthorized` | Yes (`api.test.js`) |
| TC-08 | Auth security | Tampered and expired JWT rejected | Signed expired token | `GET /api/expenses` with tampered token and expired token | `401 Unauthorized` for both | Yes (`api.test.js`) |
| TC-09 | CRUD positive | Create expense and round amount | Authenticated user | `POST /api/expenses` with `amount: 49.995`, valid category and date | `201 Created` with stored `amount` rounded to `50` | Yes (`api.test.js`) |
| TC-10 | Input validation | Reject invalid amounts and categories | Authenticated user | `POST /api/expenses` with `0`, `-5.5`, `1000000.01`, category `"Crypto"` | `400 Bad Request` for each invalid payload | Yes (`api.test.js`) |
| TC-11 | Input validation | Reject invalid calendar date | Authenticated user | `POST /api/expenses` with `date: "2026-02-29"` (non-leap year) | `400 Bad Request` with invalid ISO date message | Yes (`api.test.js`) |
| TC-12 | Boundary | Minimum amount (`0.01`) and title length (`120` vs `121`) | Authenticated user | Create with 120-char title and `0.01`, then 121-char title | `201 Created` for 120 chars; `400 Bad Request` for 121 chars | Yes (`api.test.js`) |
| TC-13 | Filtering | Filter by category, date range, and search | 3 expenses across categories and dates | `GET /api/expenses?category=Food&startDate=...&endDate=...`, and `?search=dinner` | Matching subset returned with accurate filtered `total` and `count` | Yes (`api.test.js`) |
| TC-14 | CRUD positive | Edit and delete owned expense | Expense created by User A | `PUT /api/expenses/:id` then `DELETE /api/expenses/:id` | `200 OK` with updated values; `204 No Content`; list count becomes 0 | Yes (`api.test.js`) |
| TC-15 | Authorization IDOR | Block cross-user view, edit, and delete | User A owns expense, User B logged in | User B calls `GET /api/expenses`, `PUT /api/expenses/:id`, `DELETE /api/expenses/:id` | List returns 0 items; `PUT` and `DELETE` return `403 Forbidden` | Yes (`api.test.js`) |
| TC-16 | Robustness | Malformed JSON and missing resource ID | Authenticated user | `POST` `{bad json`; `DELETE /api/expenses/999999` | `400 Bad Request` on malformed JSON; `404 Not Found` on missing ID | Yes (`api.test.js`) |
| TC-17 | UI E2E | Browser registration and session persistence | Fresh browser context | Open app, register user, reload page | Dashboard loads, user name displays, session survives reload | Yes (Playwright E2E) |
| TC-18 | UI E2E | Browser add, filter, edit, and delete expense | Logged-in browser session | Add 2 expenses, filter by category, edit first, delete second | Table rows and total update accurately in DOM after each action | Yes (Playwright E2E) |
| TC-19 | UI security XSS | Escape HTML and script tags in expense title | Logged-in browser session | Create expense titled `<img src=x onerror=...>` | Rendered as literal text in table cell with no script execution | Yes (Playwright E2E) |
| TC-20 | Scope check | Password reset and CSV export availability | App v1.0.0 running | Inspect UI and routes for `/api/auth/forgot-password` and CSV export | Not implemented in `v1.0.0`; logged as unavailable functionality | Verified |

## Testing strategy

Each automated API test creates an isolated `:memory:` SQLite database in `beforeEach`, keeping auth, validation, boundary checks, filtering math, and IDOR checks deterministic. The Playwright browser suite launches a live HTTP server on an ephemeral local port backed by `:memory:` SQLite and exercises registration, `localStorage` persistence, form submission, filtering, editing, deletion, and XSS escaping in headless Chrome.
