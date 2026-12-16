# Task 4 — TaskPulse Mini Project Management Application

**Stack:** React 19, TypeScript, Tailwind CSS v4, Node.js, Express, Zod, JWT (`jsonwebtoken`), `bcryptjs`, and SQLite (`node:sqlite`) / PostgreSQL (`pg`).

---

## Features Implemented
- **Authentication & Security:** Registration and login with `bcryptjs` password hashing, signed JWT bearer tokens, Helmet security headers, and Zod request validation.
- **Role-Based Access Control (`admin` vs `member`):**
  - **Administrators** create, edit, assign, filter, and delete tasks, inspect global statistics, and view per-member workload progress.
  - **Team Members** view their assigned tasks and update task status (`Pending` → `In Progress` → `Completed`). Server-side authorization blocks members from creating, deleting, or altering other members' tasks.
- **Database Persistence:**
  - Works **out-of-the-box** using Node's built-in `node:sqlite` (`backend/data/taskpulse.db`).
  - Supports **PostgreSQL** via `DATABASE_URL` and the production relational schema in [`schema.sql`](./schema.sql).
- **Dashboard & Responsive UI:** Live task summary counts, completion rate, assignee workload bars, real-time filtering (search, status, priority, assignee), slide-over task drawer, and inline delete confirmation.

---

## Setup & Run Instructions

### 1. Backend
```bash
cd 04_Full_Stack/backend
npm install
npm run seed      # Optional: creates demo Admin & Team Member accounts + sample tasks
npm run dev       # Starts Express API on http://localhost:4000
```

### 2. Frontend (new terminal)
```bash
cd 04_Full_Stack/frontend
npm install
npm run dev       # Starts Vite React UI on http://localhost:5173 (proxies /api -> :4000)
```

### 3. Tests & Type Checks
```bash
# Backend TypeScript check + Vitest integration tests
cd 04_Full_Stack/backend && npm run build && npm test

# Frontend TypeScript check + production build
cd ../frontend && npm run build
```

### Seeded Demo Accounts (after `npm run seed`)
- **Admin:** `admin@taskpulse.dev` / `Admin123!`
- **Team Member:** `rohan@taskpulse.dev` / `Member123!`
- **Team Member:** `meera@taskpulse.dev` / `Member123!`

---

## Documentation
- [`API.md`](./API.md) — REST endpoints, RBAC rules, and error format.
- [`schema.sql`](./schema.sql) — PostgreSQL 16+ relational DDL with constraints and manual FK indexes.
