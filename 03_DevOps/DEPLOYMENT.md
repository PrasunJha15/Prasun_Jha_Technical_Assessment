# Deployment, Secrets & Rollback Guide

## 1. Architecture & Container Topology
- **`db` (`mongo:7.0.15`):** Persistent MongoDB with named volume `mongo_data` and native `mongosh` readiness healthcheck.
- **`backend` (`node:22.14.0-alpine`):** Multi-stage build running as non-root `node` user. Exposes `/health` (liveness) and `/ready` (MongoDB connection readiness).
- **`frontend` (`nginxinc/nginx-unprivileged:1.27.4-alpine`):** Multi-stage Vite build served by unprivileged Nginx on port `8080`, proxying `/api/*` and `/health` to `backend:5000`.

## 2. Environment Variables & Secrets Management
- **Local Development:** Copy `.env.example` to `.env` (`.env` is gitignored). `compose.yaml` uses `${VAR:-fallback}` syntax so no plaintext secrets are hardcoded in Compose files.
- **CI/CD Secrets (GitHub Repository Settings → Secrets and Variables → Actions):**
  - `GITHUB_TOKEN` (automatic): pushes signed images to `ghcr.io`.
  - `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`: SSH deployment target credentials.
  - Production `.env` lives only on the target host (`/opt/mern-devops/.env`, `chmod 600`) or injected via cloud secret manager (AWS Secrets Manager / Vault).

## 3. CI/CD Pipeline Behavior (`.github/workflows/ci-cd.yml`)
1. **Pull Requests to `main`:** Runs backend lint & Vitest API tests, frontend unit tests & Vite build, and validates Docker image builds (without pushing).
2. **Merge / Push to `main`:**
   - Runs all tests and builds.
   - Builds and pushes immutable tags `:${GITHUB_SHA}` and `:latest` to `ghcr.io` using Buildx GHA layer cache.
   - Runs Trivy vulnerability scan (`CRITICAL` severity gate).
   - SSHes to the deployment host and runs `scripts/deploy.sh`.

## 4. Rollback Strategy
- **Automatic Rollback:** `scripts/deploy.sh` saves the last verified commit SHA in `.last_healthy_tag`. After pulling and starting the new `${GITHUB_SHA}` containers, it polls `/health` for up to 60 seconds. If unhealthy, it automatically invokes `scripts/rollback.sh` to restore the previous known-good SHA image tag.
- **Manual Rollback:**
  ```bash
  ./scripts/rollback.sh <previous_healthy_git_sha>
  ```
- **Database Safety:** MongoDB data resides in named volume `mongo_data`, untouched by image rollbacks or `docker compose up -d`. Never run `docker compose down -v` in production.

## 5. Execution Status in Local Environment
- **Executed & Verified Locally:**
  - Backend syntax checks (`npm run lint`) and automated Vitest + Supertest suite (`npm test`).
  - Frontend Vitest unit tests (`npm test`) and Vite production bundle (`npm run build`).
  - Docker Compose configuration syntax check (when Docker CLI is available).
- **Not Executed Locally (Documented per Assessment Instructions):**
  - Live `docker compose up --build` and GitHub Actions remote SSH deployment could not run in this local environment because the Docker Desktop Linux engine daemon was not running (`//./pipe/dockerDesktopLinuxEngine` unavailable) and no remote cloud SSH host is provisioned.
