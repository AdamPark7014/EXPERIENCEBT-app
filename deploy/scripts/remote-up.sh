#!/usr/bin/env bash
# remote-up.sh — bring up ExperienceBT on Hetzner AFTER images exist.
#
# HARD RULES (do not ignore):
# - Do NOT change GoDaddy / DNS from this script.
# - Do NOT touch Traefik routers for apex, admin., demo., panel.
# - Do NOT flip ACME to production blindly (edit traefik-main only with intent).
# - Do NOT run full `compose up` if required images are missing.
#
# STAGING CA NOTE (first HTTP-01 for new hosts):
#   Traefik static config currently uses production Let's Encrypt by default
#   (certificatesResolvers.letsencrypt — no caServer override on this VPS).
#   Before the first `up` that requests certs for terror.* / manager.* / etc.,
#   Adam should temporarily set:
#     --certificatesresolvers.letsencrypt.acme.caServer=https://acme-staging-v02.api.letsencrypt.org/directory
#   on traefik-main, restart Traefik, verify routers, THEN remove caServer for prod.
#   This script does NOT edit Traefik.
#
# IMAGES:
#   Prefer building on a laptop (or CI) and `docker load` here.
#   Disk on this VPS is often ~60% full; a full monorepo build on-box can take
#   hours and fill /var/lib/docker. Check: df -h && docker system df
#   Expected tags (or override via EBT_*_IMAGE in .env):
#     pumpkin-api:latest pumpkin-worker:latest pumpkin-web:latest
#     pumpkin-admin:latest pumpkin-taquilla:latest
#     experiencebt-corporate:latest  (only with --profile preview)
#   If pumpkin-*:latest already exist from a past event, reuse them via .env:
#     EBT_API_IMAGE=pumpkin-api:latest
#     ...
#
# Usage (on the VPS, as root):
#   cd /opt/experiencebt
#   cp -n .env.example .env && nano .env   # fill REPLACE_ME_*
#   bash scripts/remote-up.sh              # checks images, then compose up
#   bash scripts/remote-up.sh --preview    # also corporate profile
#   bash scripts/remote-up.sh --dry-run    # only checks

set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$DIR"

COMPOSE_FILE="${COMPOSE_FILE:-experiencebt-platform.yml}"
DRY_RUN=0
PREVIEW=0

for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --preview) PREVIEW=1 ;;
    -h|--help)
      sed -n '2,40p' "$0"
      exit 0
      ;;
    *)
      echo "Unknown arg: $arg" >&2
      exit 2
      ;;
  esac
done

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "Missing $DIR/$COMPOSE_FILE" >&2
  exit 1
fi

if [[ ! -f .env ]]; then
  echo "Missing $DIR/.env — copy from .env.example and fill secrets first." >&2
  exit 1
fi

# Read image overrides from .env without bash `source` (values may contain spaces).
env_get() {
  local key="$1" def="$2" line val
  line="$(grep -E "^${key}=" .env | tail -n1 || true)"
  if [[ -z "$line" ]]; then
    printf '%s' "$def"
    return
  fi
  val="${line#*=}"
  val="${val%$'\r'}"
  val="${val#\"}"; val="${val%\"}"
  val="${val#\'}"; val="${val%\'}"
  printf '%s' "$val"
}

EBT_API_IMAGE="$(env_get EBT_API_IMAGE pumpkin-api:latest)"
EBT_WORKER_IMAGE="$(env_get EBT_WORKER_IMAGE pumpkin-worker:latest)"
EBT_WEB_IMAGE="$(env_get EBT_WEB_IMAGE pumpkin-web:latest)"
EBT_ADMIN_IMAGE="$(env_get EBT_ADMIN_IMAGE pumpkin-admin:latest)"
EBT_TAQUILLA_IMAGE="$(env_get EBT_TAQUILLA_IMAGE pumpkin-taquilla:latest)"
EBT_CORPORATE_IMAGE="$(env_get EBT_CORPORATE_IMAGE experiencebt-corporate:latest)"

need_images=(
  "$EBT_API_IMAGE"
  "$EBT_WORKER_IMAGE"
  "$EBT_WEB_IMAGE"
  "$EBT_ADMIN_IMAGE"
  "$EBT_TAQUILLA_IMAGE"
)
if [[ "$PREVIEW" -eq 1 ]]; then
  need_images+=("$EBT_CORPORATE_IMAGE")
fi

echo "==> disk"
df -h / | sed -n '1,2p'
echo "==> docker images (pumpkin/experiencebt/boletera)"
docker images --format 'table {{.Repository}}\t{{.Tag}}\t{{.Size}}\t{{.CreatedSince}}' \
  | grep -iE 'REPOSITORY|pumpkin|experiencebt|boletera|ebt' || true

missing=0
for img in "${need_images[@]}"; do
  if ! docker image inspect "$img" >/dev/null 2>&1; then
    echo "MISSING image: $img" >&2
    missing=1
  else
    echo "OK image: $img"
  fi
done

if [[ "$missing" -eq 1 ]]; then
  cat >&2 <<'EOF'

Aborting: required images are not on this host.
Build elsewhere (laptop recommended), then either:
  docker save pumpkin-api pumpkin-worker pumpkin-web pumpkin-admin pumpkin-taquilla \
    | gzip > ebt-images.tgz
  # scp tarball here, then:
  gunzip -c ebt-images.tgz | docker load
Or build on the VPS only if df -h shows comfortable free space (~15G+ free)
and you accept long build times. See docs/DEPLOY-HETZNER-TERROR.md
EOF
  exit 1
fi

echo "==> network proxy (Traefik)"
docker network inspect proxy >/dev/null

COMPOSE=(docker compose -f "$COMPOSE_FILE" --env-file .env)
if [[ "$PREVIEW" -eq 1 ]]; then
  COMPOSE+=(--profile preview)
fi

if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "==> dry-run: images OK; would run:"
  echo "    ${COMPOSE[*]} up -d"
  exit 0
fi

echo "==> compose up -d (does not edit Traefik ACME)"
"${COMPOSE[@]}" up -d

echo "==> status"
"${COMPOSE[@]}" ps
echo "Done. Verify Traefik routers for terror.* only; leave apex/admin/demo/panel alone."