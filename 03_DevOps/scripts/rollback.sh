#!/usr/bin/env bash
set -euo pipefail

TARGET_TAG="${1:-}"
if [[ -z "$TARGET_TAG" && -f ".last_healthy_tag" ]]; then
  TARGET_TAG="$(cat .last_healthy_tag)"
fi

if [[ -z "$TARGET_TAG" ]]; then
  echo "Usage: ./scripts/rollback.sh <commit-sha-tag>" >&2
  exit 1
fi

echo "Rolling back services to IMAGE_TAG=${TARGET_TAG}..."
export IMAGE_TAG="$TARGET_TAG"
docker compose -f compose.yaml pull backend frontend
docker compose -f compose.yaml up -d --remove-orphans

for i in {1..10}; do
  if curl -fsS "http://127.0.0.1:${FRONTEND_PORT:-8080}/health" | grep -q '"status":"ok"'; then
    echo "Rollback to $TARGET_TAG verified healthy."
    exit 0
  fi
  sleep 3
done

echo "Rollback health check failed!" >&2
exit 1
