#!/usr/bin/env bash
# remote-recreate.sh — recreate selected ExperienceBT services after docker load.
#
# HARD RULES:
# - Does NOT edit Traefik, ACME, nexara, DNS, or GoDaddy.
# - Does NOT rewrite /opt/experiencebt/.env.
# - Default is --dry-run friendly: pass --dry-run to print only.
#
# Usage (on VPS as root):
#   cd /opt/experiencebt
#   bash scripts/remote-recreate.sh --dry-run manager taquilla web
#   bash scripts/remote-recreate.sh manager taquilla web
#   bash scripts/remote-recreate.sh api          # after clean API image load
#   bash scripts/remote-recreate.sh --all        # all non-profile services
#
# Compose file: experiencebt-platform.yml (same dir as this scripts/ parent).

set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$DIR"

COMPOSE_FILE="${COMPOSE_FILE:-experiencebt-platform.yml}"
DRY_RUN=0
ALL=0
SERVICES=()

for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --all) ALL=1 ;;
    -h|--help)
      sed -n '2,25p' "$0"
      exit 0
      ;;
    -*)
      echo "Unknown flag: $arg" >&2
      exit 2
      ;;
    *)
      SERVICES+=("$arg")
      ;;
  esac
done

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "Missing $DIR/$COMPOSE_FILE" >&2
  exit 1
fi

if [[ ! -f .env ]]; then
  echo "Missing $DIR/.env" >&2
  exit 1
fi

# Known compose service names (non-preview).
KNOWN=(db redis api worker web manager taquilla)
# corporate is profile preview — allow if explicitly named.
ALLOWED=("${KNOWN[@]}" corporate)

if [[ "$ALL" -eq 1 ]]; then
  SERVICES=(api worker web manager taquilla)
fi

if [[ "${#SERVICES[@]}" -eq 0 ]]; then
  echo "Pass service names (manager taquilla web …) or --all" >&2
  echo "Example: bash scripts/remote-recreate.sh --dry-run manager taquilla web" >&2
  exit 2
fi

for svc in "${SERVICES[@]}"; do
  ok=0
  for a in "${ALLOWED[@]}"; do
    if [[ "$svc" == "$a" ]]; then ok=1; break; fi
  done
  if [[ "$ok" -eq 0 ]]; then
    echo "Unknown service: $svc (allowed: ${ALLOWED[*]})" >&2
    exit 2
  fi
done

COMPOSE=(docker compose -f "$COMPOSE_FILE" --env-file .env)

echo "==> compose: $DIR/$COMPOSE_FILE"
echo "==> services: ${SERVICES[*]}"

# Warn if API still has a one-shot env scrub overlay (pre-clean-image era).
if printf '%s\n' "${SERVICES[@]}" | grep -qx api; then
  if docker inspect ebt-api --format '{{json .Config.Cmd}}' 2>/dev/null | grep -qE 'env\.local|entrypoint-clean|rm -f /app/\.env'; then
    echo "NOTE: ebt-api container Cmd still scrubs .env.local (overlay era)." >&2
    echo "      After loading a clean experiencebt-api image (Dockerfile strips env files +" >&2
    echo "      load-env skips override in production), recreate api so Cmd is default." >&2
    echo "      See docs/DEPLOY-ITERATE.md § API limpia." >&2
  fi
fi

if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "==> dry-run: would run:"
  echo "    ${COMPOSE[*]} up -d --force-recreate --no-deps ${SERVICES[*]}"
  echo "    ${COMPOSE[*]} ps ${SERVICES[*]}"
  exit 0
fi

echo "==> recreate (force, no-deps — leaves db/redis/Traefik alone unless named)"
"${COMPOSE[@]}" up -d --force-recreate --no-deps "${SERVICES[@]}"
echo "==> status"
"${COMPOSE[@]}" ps "${SERVICES[@]}"
echo "Done. Traefik / nexara ACME / DNS untouched."
