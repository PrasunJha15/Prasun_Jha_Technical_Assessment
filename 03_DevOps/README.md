# Task 3: MERN containerization and CI/CD pipeline

## Folder contents

- [`backend/`](./backend/) holds the Express and Mongoose REST API (`/health`, `/ready`, `/api/items`), Vitest and Supertest specs, and multi-stage [`backend/Dockerfile`](./backend/Dockerfile).
- [`frontend/`](./frontend/) holds the React and Vite app, unprivileged Nginx reverse proxy config, Vitest client tests, and multi-stage [`frontend/Dockerfile`](./frontend/Dockerfile).
- [`compose.yaml`](./compose.yaml) and [`compose.override.yaml`](./compose.override.yaml) define Docker Compose v2 services with native healthchecks and dependency ordering.
- [`.github/workflows/ci-cd.yml`](./.github/workflows/ci-cd.yml) defines the GitHub Actions pipeline (a copy also sits at the repository root `.github/workflows/ci-cd.yml` so GitHub Actions triggers on push).
- [`scripts/deploy.sh`](./scripts/deploy.sh) and [`scripts/rollback.sh`](./scripts/rollback.sh) run immutable SHA rollouts and automatic rollback on failed healthchecks.
- [`DEPLOYMENT.md`](./DEPLOYMENT.md) documents secrets, CI/CD stages, rollback behavior, and local execution boundaries.

## Quick local run without Docker

```bash
# Backend lint and tests
cd 03_DevOps/backend && npm install && npm run lint && npm test

# Frontend tests and production build
cd ../frontend && npm install && npm test && npm run build
```

## Run with Docker Compose

```bash
cd 03_DevOps
cp .env.example .env
docker compose up --build -d
# Open http://localhost:8080
```
