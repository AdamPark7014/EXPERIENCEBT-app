#!/bin/bash
# Delete ONLY regenerable dirs after IRREPLACEABLE PASS.
# Never touch backend/, nginx/, compose, gafetes_*, volumes, /root/backups (except writing new archive).
set -eu
TS=$(date -u +%Y%m%dT%H%M%SZ)
ARCHIVE=/root/backups/registro/regenerable_host_dirs_${TS}.tar.gz
LIST=/tmp/regenerable_dirs_${TS}.txt

DIRS=(
  /opt/sistema-registro-eventos/frontend
  /opt/sistema-registro-eventos/css
  /opt/sistema-registro-eventos/qrs_para_imprimir
  /opt/sistema-registro-eventos/temp_print
  /opt/registro-eventos-app/frontend
  /opt/registro-eventos-app/css
  /opt/registro-eventos-app/qrs_para_imprimir
  /opt/registro-eventos-app/temp_print
)

echo "=== PRECHECK IRREPLACEABLE still present ==="
ELISA_N=$(find /root/backups/registro/gafetes_elisa_guardados_rescued_20260731T051933Z -type f -name '*.pdf' | wc -l)
GUARD_N=$(find /root/backups/registro/gafetes_guardados_rescued_20260731T051933Z -type f -name '*.pdf' | wc -l)
STG_E=$(find /var/lib/docker/volumes/registro_staging_gafetes/_data/legacy/elisa -type f -name '*.pdf' | wc -l)
STG_G=$(find /var/lib/docker/volumes/registro_staging_gafetes/_data/legacy/guardados -type f -name '*.pdf' | wc -l)
CTR_E=$(docker exec flask_registro_app sh -c 'find /app/gafetes_elisa_guardados -type f -name "*.pdf" | wc -l')
BRAND_API=/opt/registro-eventos-app/apps/api/assets/badges/gala-de-estrellas.png
BRAND_WEB=/opt/registro-eventos-app/apps/web/public/brand/gala-de-estrellas.png
echo ELISA_BACKUP=$ELISA_N STAGING_ELISA=$STG_E CTR_ELISA=$CTR_E GUARD_BACKUP=$GUARD_N STAGING_GUARD=$STG_G
test "$ELISA_N" = "724" -a "$STG_E" = "724" -a "$CTR_E" = "724" || { echo FAIL_ELISA; exit 2; }
test "$GUARD_N" = "36" -a "$STG_G" = "36" || { echo FAIL_GUARDADOS; exit 3; }
test -f "$BRAND_API" -a -f "$BRAND_WEB" || { echo FAIL_BRAND; exit 4; }
test -d /opt/sistema-registro-eventos/backend || { echo FAIL_BACKEND; exit 5; }
test -f /opt/sistema-registro-eventos/docker-compose.yml || { echo FAIL_COMPOSE; exit 6; }
test -d /opt/sistema-registro-eventos/nginx || { echo FAIL_NGINX; exit 7; }
docker ps --filter name=flask_registro_app --format '{{.Names}} {{.Status}}' | grep -q flask_registro_app
docker ps --filter name=nginx_registro_proxy --format '{{.Names}} {{.Ports}}' | grep -E ':80|:443'
echo PRECHECK_OK

: > "$LIST"
EXIST=()
for d in "${DIRS[@]}"; do
  if [ -e "$d" ]; then
    echo "WILL_DELETE $d"
    echo "$d" >> "$LIST"
    EXIST+=("$d")
  else
    echo "ALREADY_GONE $d"
  fi
done

if [ ${#EXIST[@]} -eq 0 ]; then
  echo NOTHING_TO_DELETE
  exit 0
fi

echo "=== ARCHIVE to $ARCHIVE ==="
tar -czf "$ARCHIVE" "${EXIST[@]}"
ls -la "$ARCHIVE"
sha256sum "$ARCHIVE" | tee /root/backups/registro/regenerable_host_dirs_${TS}.sha256

echo "=== DELETE ==="
for d in "${EXIST[@]}"; do
  # safety: basename must be one of allowed
  base=$(basename "$d")
  case "$base" in
    frontend|css|qrs_para_imprimir|temp_print) ;;
    *) echo "REFUSE $d"; exit 8 ;;
  esac
  # refuse if path is backend/nginx/gafetes
  case "$d" in
    *backend*|*nginx*|*gafetes*|*backups*) echo "REFUSE_PROTECTED $d"; exit 9 ;;
  esac
  rm -rf "$d"
  if [ -e "$d" ]; then echo "DELETE_FAIL $d"; exit 10; fi
  echo "DELETED $d"
done

echo "=== POSTCHECK ==="
for d in "${DIRS[@]}"; do
  if [ -e "$d" ]; then echo "STILL_EXISTS $d"; else echo "GONE $d"; fi
done
echo "KEPT backend=$(test -d /opt/sistema-registro-eventos/backend && echo yes)"
echo "KEPT nginx=$(test -d /opt/sistema-registro-eventos/nginx && echo yes)"
echo "KEPT compose=$(test -f /opt/sistema-registro-eventos/docker-compose.yml && echo yes)"
echo "KEPT gafetes_guardados=$(find /opt/sistema-registro-eventos/gafetes_guardados -type f -name '*.pdf' | wc -l)"
echo "KEPT backups_elisa=$ELISA_N"
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}' | head -20
curl -sS -o /dev/null -w 'staging=%{http_code} prod80=%{http_code}\n' http://127.0.0.1:8080/ http://127.0.0.1/ || true
echo DELETE_DONE archive=$ARCHIVE
