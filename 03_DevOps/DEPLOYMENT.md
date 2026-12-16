# Deployment, secrets, and rollback guide

## Architecture and container topology

The stack runs three services defined in [`compose.yaml`](./compose.yaml):

1. `db` (`mongo:7.0.15`) persists data in the named volume `mongo_data` and exposes a `mongosh` ping healthcheck.
2. `backend` (`node:22-alpine`) builds in four stages, strips `npm` and `corepack` from the runtime image, patches Alpine libraries with `apk upgrade --no-cache`, runs as non-root `USER node`, and exposes `/health` (liveness) and `/ready` (MongoDB connection readiness).
3. `frontend` (`nginxinc/nginx-unprivileged:1.27-alpine`) builds the Vite bundle and serves it as `USER nginx` on port `8080`, proxying `/api/*` and `/health` to `backend:5000`.

## Environment variables and secrets management

Copy `.env.example` to `.env` for local runs (`.env` is gitignored). `compose.yaml` uses `${VAR:-fallback}` substitution so no secrets live in version control.

For GitHub Actions, `GITHUB_TOKEN` is automatic for pushing signed images to `ghcr.io`. Remote SSH deployment uses `DEPLOY_HOST`, `DEPLOY_USER`, and `DEPLOY_SSH_KEY` repository secrets paired with a repository variable `DEPLOY_ENABLED=true`. Production `.env` files remain only on the target host (`/opt/mern-devops/.env`, mode `600`).

## CI/CD pipeline behavior

On pull requests to `main`, `.github/workflows/ci-cd.yml` runs backend lint and Vitest API tests (`test-backend`), frontend unit tests and Vite build (`test-and-build-frontend`), and validates Docker image builds without pushing.

On push to `main`, `build-and-push` pushes immutable `:${GITHUB_SHA}` and `:latest` images to `ghcr.io` using lowercase owner names, scans the backend image with `aquasecurity/trivy-action@v0.36.0` (blocking on `CRITICAL` vulnerabilities), and triggers `deploy` via SSH when `vars.DEPLOY_ENABLED == 'true'`.

## Rollback strategy

`scripts/deploy.sh` saves the last healthy commit SHA in `.last_healthy_tag`. After pulling and starting the new `${GITHUB_SHA}` images, it polls `/health` through the Nginx proxy up to 12 times at 5-second intervals. If `/health` never reports `"status":"ok"`, it calls `scripts/rollback.sh` to restore the previous known-good SHA tag. Operators can also trigger a manual rollback with `./scripts/rollback.sh <previous_healthy_git_sha>`. MongoDB data stays safe in the named volume `mongo_data` across container updates and rollbacks; never run `docker compose down -v` in production.

## Execution status

Backend lint (`npm run lint`), backend Vitest specs (`npm test`, 3/3 passed), frontend Vitest specs (`npm test`, 2/2 passed), frontend production bundle (`npm run build`), `docker compose -f compose.yaml config --quiet`, and the full GitHub Actions CI run (`test-backend`, `test-and-build-frontend`, and `build-and-push` with Trivy scan) passed. Local `docker compose up --build` and remote SSH deployment did not run because the local Docker Desktop engine pipe (`//./pipe/dockerDesktopLinuxEngine`) was unavailable and no remote SSH host is provisioned.
