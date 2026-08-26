#!/bin/bash
set -euo pipefail
echo '=== PDF file-byte sum compare ==='
SRC=$(docker exec flask_registro_app sh -c 'find /app/gafetes_elisa_guardados -type f -name "*.pdf" -printf "%s\n" | awk "{s+=\$1} END{print s}"')
ELISA=/root/backups/registro/gafetes_elisa_guardados_rescued_20260731T051933Z
DST=$(find "$ELISA" -type f -name '*.pdf' -printf '%s\n' | awk '{s+=$1} END{print s}')
STG=$(find /var/lib/docker/volumes/registro_staging_gafetes/_data/legacy/elisa -type f -name '*.pdf' -printf '%s\n' | awk '{s+=$1} END{print s}')
echo SRC=$SRC DST=$DST STG=$STG
if [ "$SRC" = "$DST" ] && [ "$SRC" = "$STG" ]; then echo ELISA_BYTES_OK; else echo ELISA_BYTES_FAIL; fi
HG=$(find /opt/sistema-registro-eventos/gafetes_guardados -type f -name '*.pdf' -printf '%s\n' | awk '{s+=$1} END{print s}')
SG=$(find /var/lib/docker/volumes/registro_staging_gafetes/_data/legacy/guardados -type f -name '*.pdf' -printf '%s\n' | awk '{s+=$1} END{print s}')
echo HG=$HG SG=$SG
if [ "$HG" = "$SG" ]; then echo GUARDADOS_BYTES_OK; else echo GUARDADOS_BYTES_FAIL; fi
echo '=== staging api volume mount check ==='
docker exec registro_staging_api sh -c 'echo API_ELISA=$(find /app/apps/api/gafetes_output/legacy/elisa -type f -name "*.pdf" 2>/dev/null | wc -l); echo API_GUARD=$(find /app/apps/api/gafetes_output/legacy/guardados -type f -name "*.pdf" 2>/dev/null | wc -l); ls -la /app/apps/api/gafetes_output/legacy/ 2>/dev/null | head; du -sb /app/apps/api/gafetes_output/legacy/elisa 2>/dev/null || true'
echo '=== remote nest tree bits ==='
ls /opt/registro-eventos-app/apps/api/assets 2>/dev/null || echo NO_ASSETS
ls /opt/registro-eventos-app/apps/api/src 2>/dev/null || true
test -f /opt/registro-eventos-app/.env.staging && echo ENV_STAGING_OK || echo ENV_STAGING_MISSING
ls /opt/sistema-registro-eventos/backend/*.png /opt/sistema-registro-eventos/backend/*.jpg 2>/dev/null || true
ls -la "/opt/sistema-registro-eventos/backend/GALA DE ESTELLAS.png" 2>/dev/null || true
