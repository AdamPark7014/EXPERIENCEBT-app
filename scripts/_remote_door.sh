#!/bin/bash
set -eu
APIKEY=$(grep -E '^SCAN_API_KEY=' /opt/registro-eventos-app/.env.staging | head -1 | cut -d= -f2- | tr -d '"' | tr -d "'" || true)
echo "APIKEY_LEN=${#APIKEY}"
HDR=(-H "Content-Type: application/json")
if [ -n "${APIKEY}" ]; then HDR+=(-H "x-scan-key: ${APIKEY}"); fi

scan() {
  local code="$1"; local modo="${2:-entrada}"; local filtro="${3:-}"
  local body
  if [ -n "$filtro" ]; then
    body=$(printf '{"code":"%s","modo":"%s","filtro":"%s"}' "$code" "$modo" "$filtro")
  else
    body=$(printf '{"code":"%s","modo":"%s"}' "$code" "$modo")
  fi
  echo "--- SCAN code=$code modo=$modo filtro=${filtro:-} ---"
  curl -sS -X POST http://127.0.0.1:8080/api/scan "${HDR[@]}" -d "$body"
  echo
}

echo '=== sample legacy rows ==='
docker exec registro_staging_db psql -U postgres -d bd_pruebas -c "
SELECT kind::text, \"legacyNumericId\", confirmado, asistencias, \"qrPayload\"
FROM registrations
WHERE \"legacyNumericId\" IS NOT NULL
ORDER BY kind::text, \"legacyNumericId\"
LIMIT 25;"

AID=$(docker exec registro_staging_db psql -U postgres -d bd_pruebas -tAc "SELECT \"legacyNumericId\" FROM registrations WHERE kind='estudiante' AND \"legacyNumericId\" IS NOT NULL ORDER BY 1 LIMIT 1" | tr -d ' ')
EID=$(docker exec registro_staging_db psql -U postgres -d bd_pruebas -tAc "SELECT \"legacyNumericId\" FROM registrations WHERE kind='elisa' AND \"legacyNumericId\" IS NOT NULL ORDER BY 1 LIMIT 1" | tr -d ' ')
EMP=$(docker exec registro_staging_db psql -U postgres -d bd_pruebas -tAc "SELECT \"legacyNumericId\" FROM registrations WHERE kind='empresa' AND \"legacyNumericId\" IS NOT NULL ORDER BY 1 LIMIT 1" | tr -d ' ')
EMP_CONF=$(docker exec registro_staging_db psql -U postgres -d bd_pruebas -tAc "SELECT \"legacyNumericId\" FROM registrations WHERE kind='empresa' AND confirmado=true AND \"legacyNumericId\" IS NOT NULL ORDER BY 1 LIMIT 1" | tr -d ' ')
echo AID=$AID EID=$EID EMP=$EMP EMP_CONF=$EMP_CONF

scan "EMPRESARIO-${EMP}" entrada
scan "EMPRESARIO-${EMP_CONF}" entrada
scan "EMPRESARIO-${EMP_CONF}" salida
scan "ALUMNO-${AID}" entrada
scan "ELISA_CARRILLO-${EID}" entrada
scan "${EMP_CONF}" entrada
scan "EMPRESARIO-${EMP_CONF}" entrada TODOS

UUID=$(docker exec registro_staging_db psql -U postgres -d bd_pruebas -tAc "SELECT uuid FROM registrations WHERE confirmado=true ORDER BY \"createdAt\" DESC LIMIT 1" | tr -d ' ')
echo UUID=$UUID
scan "$UUID" entrada
echo DOOR_DONE
