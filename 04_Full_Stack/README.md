# Task 4: TaskPulse project management application

TaskPulse is built with React 19, TypeScript, Tailwind CSS v4, Node.js, Express, Zod, JWT (`jsonwebtoken`), `bcryptjs`, and SQLite (`node:sqlite`) or PostgreSQL (`pg`).

## Implemented features

1. Registration and login hash passwords with `bcryptjs`, issue signed JWT bearer tokens, apply Helmet security headers, and validate request bodies with Zod.
2. Role-based access control separates `admin` and `member` permissions. Administrators create, assign, edit, filter, and delete tasks and inspect global stats plus per-member workload progress. Team members view tasks assigned to them and update task status (`Pending`, `In Progress`, `Completed`); server-side checks block members from creating, deleting, or editing another user's task.
3. Database persistence works out of the box with Node's built-in `node:sqlite` (`backend/data/taskpulse.db`) and switches to PostgreSQL when `DATABASE_URL` is configured against [`schema.sql`](./schema.sql).
4. The responsive React workspace includes live statistics cards, assignee workload bars, real-time filters (search, status, priority, assignee), a slide-over task drawer, and two-step inline delete confirmation.

## Setup and run instructions

### 1. Backend

```bash
cd 04_Full_Stack/backend
npm install
npm run seed      # Optional: seeds demo Admin and Team Member accounts plus 3 sample tasks
npm run dev       # Starts Express API on http://localhost:4000
```

### 2. Frontend

```bash
cd 04_Full_Stack/frontend
npm install
npm run dev       # Starts Vite React UI on http://localhost:5173 (proxies /api to :4000)
```

### 3. Type checks and tests

```bash
# Backend TypeScript check and Vitest integration tests
cd 04_Full_Stack/backend && npm run build && npm test

# Frontend TypeScript check and production build
cd ../frontend && npm run build
```

### Seeded demo accounts (`npm run seed`)

- Admin: `admin@taskpulse.dev` / `Admin123!`
- Team Member: `rohan@taskpulse.dev` / `Member123!`
- Team Member: `meera@taskpulse.dev` / `Member123!`

## Documentation

- [`API.md`](./API.md) documents REST endpoints, RBAC rules, and error payloads.
- [`schema.sql`](./schema.sql) defines the PostgreSQL 16+ tables, check constraints, and manual FK indexes.
