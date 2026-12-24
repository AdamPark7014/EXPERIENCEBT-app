#!/usr/bin/env sh
# Build a Boletera image using docker/.dockerignore (repo-root context).
# Many Docker CLIs lack --ignorefile; this script replaces root .dockerignore
# contents for the build and always restores the original bytes.
#
# HARD RULE: never run two build.sh / build.ps1 in parallel on the same
# checkout — both swap root .dockerignore. Prefer sequential builds or
# deploy/scripts/rebuild-and-push.ps1.
#
# Usage:
#   ./docker/build.sh docker/api.Dockerfile experiencebt-api:latest
#   ./docker/build.sh docker/web.Dockerfile experiencebt-feria-web:latest --build-arg NEXT_PUBLIC_API_URL=https://feriapuebla.experiencebt.com.mx/api/v1

set -eu
ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
DOCKERFILE="${1:?usage: $0 <dockerfile> <tag> [extra docker build args...]}"
TAG="${2:?usage: $0 <dockerfile> <tag> [extra docker build args...]}"
shift 2

DOCKERIGNORE="$ROOT/.dockerignore"
PREFERRED="$ROOT/docker/.dockerignore"
LOCK="$ROOT/docker/.build.lock"
BAK="$(mktemp)"

# Portable exclusive lock (mkdir). Stale lock: remove docker/.build.lock if no builder alive.
if ! mkdir "$LOCK" 2>/dev/null; then
  echo "ERROR: another docker/build.* holds $LOCK" >&2
  echo "Do NOT parallel-build (dockerignore race). Build sequentially." >&2
  exit 1
fi

cd "$ROOT"
had_ignore=0
if [ -f "$DOCKERIGNORE" ]; then
  cp "$DOCKERIGNORE" "$BAK"
  had_ignore=1
fi

cleanup() {
  if [ "$had_ignore" -eq 1 ]; then
    cp "$BAK" "$DOCKERIGNORE"
  else
    rm -f "$DOCKERIGNORE"
  fi
  rm -f "$BAK"
  rmdir "$LOCK" 2>/dev/null || rm -rf "$LOCK"
}
trap cleanup EXIT INT TERM

cp "$PREFERRED" "$DOCKERIGNORE"

echo ">> docker build -f $DOCKERFILE -t $TAG $* ."
docker build -f "$DOCKERFILE" -t "$TAG" "$@" .
