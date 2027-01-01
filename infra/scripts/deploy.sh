#!/usr/bin/env sh
set -eu

# Use the same guarded path as deploy-local.ps1 for an existing installation.
# Cold start is reserved for a fresh host or an explicit offline restore.
if [ "${1:-}" = "--prepare" ]; then
  exec node infra/scripts/rollout.mjs prepare .env
fi
EXISTING=$(docker ps -a -q --filter label=com.docker.compose.project=autosale --filter label=com.docker.compose.service=proxy)
if [ -n "$EXISTING" ] && [ "${1:-}" != "--offline" ]; then
  exec node infra/scripts/rollout.mjs rollout .env
fi
LOCK=$(docker ps -aq --filter name=^/autosale-release-lock$)
LIVE=$(docker compose ps -q --status running proxy api web worker)
if [ -n "$LOCK" ] || [ -n "$LIVE" ]; then
  echo "Cannot bootstrap an active release." >&2
  exit 1
fi

COMPOSE_FILES="-f compose.yaml"
if [ -f secrets/google-service-account.json ]; then
  COMPOSE_FILES="$COMPOSE_FILES -f compose.google-sheets.yaml"
fi

# shellcheck disable=SC2086
docker compose $COMPOSE_FILES config --quiet
# shellcheck disable=SC2086
COMPOSE_PARALLEL_LIMIT=1 docker compose $COMPOSE_FILES build
# Start only stateful dependencies before running the one-shot migration.
# shellcheck disable=SC2086
docker compose $COMPOSE_FILES up -d --wait postgres redis minio
# A non-zero migration exit stops this script before application rollout.
# shellcheck disable=SC2086
docker compose $COMPOSE_FILES run --rm migrate
# Provision and rotate the non-owner API/worker identities only after schema
# migrations succeed. A failure stops rollout before application replacement.
# shellcheck disable=SC2086
docker compose $COMPOSE_FILES run --rm --no-deps database_roles
# Wait for every application health check so CI never reports a deployment as
# successful while the API, worker, or web container is still unhealthy.
# shellcheck disable=SC2086
docker compose $COMPOSE_FILES up -d --wait
# shellcheck disable=SC2086
docker compose $COMPOSE_FILES ps

if [ -n "${DEPLOY_HEALTHCHECK_URL:-}" ]; then
  case "$DEPLOY_HEALTHCHECK_URL" in
    https://*|http://*) ;;
    *)
      echo "DEPLOY_HEALTHCHECK_URL must start with http:// or https://" >&2
      exit 1
      ;;
  esac

  curl --fail --silent --show-error \
    --retry 5 \
    --retry-delay 3 \
    --retry-all-errors \
    --max-time 15 \
    "$DEPLOY_HEALTHCHECK_URL" >/dev/null
fi
