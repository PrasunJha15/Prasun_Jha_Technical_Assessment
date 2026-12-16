# Task 3 — MERN Containerization & CI/CD Pipeline

## Contents
- [`backend/`](./backend/) — Express + Mongoose REST API (`/health`, `/ready`, `/api/items`), Vitest/Supertest tests, multi-stage [`backend/Dockerfile`](./backend/Dockerfile).
- [`frontend/`](./frontend/) — React + Vite frontend + unprivileged Nginx reverse proxy, Vitest tests, multi-stage [`frontend/Dockerfile`](./frontend/Dockerfile).
- [`compose.yaml`](./compose.yaml) & [`compose.override.yaml`](./compose.override.yaml) — Docker Compose v2 configuration with service healthchecks & dependency ordering.
- [`.github/workflows/ci-cd.yml`](./.github/workflows/ci-cd.yml) — GitHub Actions CI/CD workflow *(note: when submitting `03_DevOps` as a standalone GitHub repository, keep `.github/workflows/ci-cd.yml` at repo root; if submitting the monorepo, copy it to the repo root `.github/workflows/`)*.
- [`scripts/deploy.sh`](./scripts/deploy.sh) & [`scripts/rollback.sh`](./scripts/rollback.sh) — Zero-downtime-style immutable SHA deployment + automatic healthcheck rollback.
- [`DEPLOYMENT.md`](./DEPLOYMENT.md) — Secrets, CI/CD stages, rollback strategy, and local vs cloud execution notes.

## Quick Local Run (Without Docker)
```bash
# Backend tests & lint
cd 03_DevOps/backend && npm install && npm run lint && npm test

# Frontend tests & production build
cd ../frontend && npm install && npm test && npm run build
```

## Run with Docker Compose
```bash
cd 03_DevOps
cp .env.example .env
docker compose up --build -d
# Open http://localhost:8080
```
