#!/usr/bin/env bash
set -euo pipefail

# Immutable rolling deployment with automated health verification and rollback.
# Required env: IMAGE_TAG (commit SHA), BACKEND_IMAGE, FRONTEND_IMAGE

STATE_FILE=".last_healthy_tag"
PREVIOUS_TAG=""
if [[ -f "$STATE_FILE" ]]; then
  PREVIOUS_TAG="$(cat "$STATE_FILE")"
fi

echo "Deploying IMAGE_TAG=${IMAGE_TAG} (previous healthy: ${PREVIOUS_TAG:-none})"

docker compose -f compose.yaml pull backend frontend
docker compose -f compose.yaml up -d --remove-orphans

echo "Verifying /health endpoint through frontend proxy..."
HEALTHY=false
for i in {1..12}; do
  if curl -fsS "http://127.0.0.1:${FRONTEND_PORT:-8080}/health" | grep -q '"status":"ok"'; then
    HEALTHY=true
    break
  fi
  echo "Waiting for healthy response ($i/12)..."
  sleep 5
done

if [[ "$HEALTHY" == "true" ]]; then
  echo "$IMAGE_TAG" > "$STATE_FILE"
  echo "Deployment succeeded and verified healthy for $IMAGE_TAG"
  exit 0
fi

echo "ERROR: Health check failed for $IMAGE_TAG!"
if [[ -n "$PREVIOUS_TAG" ]]; then
  echo "Triggering automatic rollback to $PREVIOUS_TAG..."
  IMAGE_TAG="$PREVIOUS_TAG" bash ./scripts/rollback.sh "$PREVIOUS_TAG"
fi
exit 1
