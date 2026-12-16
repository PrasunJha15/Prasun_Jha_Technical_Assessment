# Technical Interview Assessment — Submission Summary

**Candidate:** Prasun Jha  
**Repository Structure:** Four dedicated task directories with source code, diagrams, tests, CI/CD configurations, and setup instructions.

---

## Deliverables Index

| Task | Folder | Highlights |
|---|---|---|
| **1. System Design** | [`01_System_Design/`](./01_System_Design/) | [`README.md`](./01_System_Design/README.md) (10k DAU capacity math, Mermaid C4/flowchart & sequence diagrams, ER diagram, REST API specs, 3-layer double-booking prevention, transactional outbox email pipeline) + [`schema.sql`](./01_System_Design/schema.sql) (PostgreSQL 16 DDL with GiST `EXCLUDE` constraint) |
| **2. Software Testing** | [`02_Testing/`](./02_Testing/) | [`TEST_CASES.md`](./02_Testing/TEST_CASES.md) (20 test cases), [`app/`](./02_Testing/app/) (reference `ExpenseTracker v1.0.0`), [`tests/`](./02_Testing/tests/) (13 Vitest+Supertest API specs + Playwright Chrome E2E/XSS suite), [`TEST_EXECUTION_REPORT.md`](./02_Testing/TEST_EXECUTION_REPORT.md), [`BUG_REPORT.md`](./02_Testing/BUG_REPORT.md) |
| **3. DevOps Engineering** | [`03_DevOps/`](./03_DevOps/) | Full MERN stack (`backend/` + `frontend/`), multi-stage non-root `Dockerfile`s, Docker Compose v2 [`compose.yaml`](./03_DevOps/compose.yaml) + [`compose.override.yaml`](./03_DevOps/compose.override.yaml), GitHub Actions [`.github/workflows/ci-cd.yml`](./03_DevOps/.github/workflows/ci-cd.yml), [`scripts/deploy.sh`](./03_DevOps/scripts/deploy.sh) & [`scripts/rollback.sh`](./03_DevOps/scripts/rollback.sh), [`DEPLOYMENT.md`](./03_DevOps/DEPLOYMENT.md) |
| **4. Full-Stack Engineering** | [`04_Full_Stack/`](./04_Full_Stack/) | **TaskPulse** (React 19 + TypeScript + Tailwind CSS v4 + Node.js + Express + Zod + JWT + `bcryptjs` + SQLite/PostgreSQL), [`schema.sql`](./04_Full_Stack/schema.sql), [`API.md`](./04_Full_Stack/API.md), [`backend/tests/api.test.ts`](./04_Full_Stack/backend/tests/api.test.ts) |

---

## Assumptions, Limitations & Unexecuted Stages

1. **No Existing ExpenseTracker / MERN Starter Repo Provided:**
   - For **Task 2**, a clean, self-contained `ExpenseTracker v1.0.0` (Express + Node `node:sqlite` + HTML/JS UI) is bundled in `02_Testing/app/` so all 14 automated API and Playwright E2E specs execute deterministically offline. Password reset and CSV export are not implemented in `v1.0.0` and are documented honestly in `02_Testing/BUG_REPORT.md`.
   - For **Task 3**, a complete MERN stack checklist app (`MongoDB + Express + React + Node.js`) is included in `03_DevOps/` so Dockerfiles, Compose wiring, tests, and CI/CD run cleanly.
2. **Docker Daemon & Remote Cloud Deployment (`03_DevOps`):**
   - Backend lint/tests, frontend unit tests/Vite build, and `docker compose -f compose.yaml config --quiet` were executed and verified locally.
   - Live container runtime (`docker compose up --build`) and GitHub Actions remote SSH deployment were **not** executed locally because the Docker Desktop Linux engine daemon was not running in the local environment (`//./pipe/dockerDesktopLinuxEngine` unavailable) and no remote SSH server was provisioned.
3. **Database Persistence (`04_Full_Stack`):**
   - `04_Full_Stack/backend` supports **PostgreSQL** via `DATABASE_URL` (matching `04_Full_Stack/schema.sql`) and automatically falls back to Node's built-in `node:sqlite` (`backend/data/taskpulse.db`) when `DATABASE_URL` is unset so reviewers can start and test the full-stack app immediately with zero external DB setup.
4. **Credentials & Secrets:**
   - Zero live credentials or API keys are committed. Only `.env.example` templates and clearly labeled local demo seed credentials (`npm run seed`) are provided.
5. **External Assistance & Agent Skills Disclosure:**
   - AI coding assistance and domain-specific engineering skills (`mermaid-diagrams`, `postgresql-table-design`, `javascript-testing-patterns`, `webapp-testing`, `multi-stage-dockerfile`, `docker-compose-patterns`, `github-actions-templates`, `nodejs-backend-patterns`, `frontend-design`, `impeccable`, `tailwind-design-system`, `vercel-react-best-practices`, `playwright-cli`) were used to structure best practices, diagrams, tests, and implementation, with all runnable code and tests verified directly on this machine.
