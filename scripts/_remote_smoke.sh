#!/bin/bash
set -eu
echo '=== SMOKE :8080 ==='
curl -sS -o /dev/null -w 'root=%{http_code}\n' http://127.0.0.1:8080/
curl -sS -o /dev/null -w 'escanear=%{http_code}\n' http://127.0.0.1:8080/escanear
curl -sS -o /dev/null -w 'empresarios=%{http_code}\n' http://127.0.0.1:8080/empresarios
curl -sS -o /dev/null -w 'estudiantes=%{http_code}\n' http://127.0.0.1:8080/estudiantes
curl -sS -o /dev/null -w 'eventoelisa=%{http_code}\n' http://127.0.0.1:8080/eventoelisa
echo -n 'health_body='; curl -sS http://127.0.0.1:8080/health || curl -sS http://127.0.0.1:8080/api/health || true; echo
# prove scanner HTML has modo/filtro
echo -n 'escanear_has_filtro='; curl -sS http://127.0.0.1:8080/escanear | grep -c 'select_filtro\|filtro' || true
echo -n 'escanear_has_modo='; curl -sS http://127.0.0.1:8080/escanear | grep -c 'modoEntrada\|Entrada\|Salida' || true
# brand in baked api image
docker exec registro_staging_api sh -c 'ls -la /app/apps/api/assets/badges/gala-de-estrellas.png; echo API_ELISA=$(find /app/apps/api/gafetes_output/legacy/elisa -type f -name "*.pdf" | wc -l); echo API_GUARD=$(find /app/apps/api/gafetes_output/legacy/guardados -type f -name "*.pdf" | wc -l)'
docker exec registro_staging_web sh -c 'ls -la /app/apps/web/public/brand/ 2>/dev/null || ls -la /app/public/brand/ 2>/dev/null || find /app -name gala-de-estrellas.png 2>/dev/null | head'
echo '=== Flask still on 80/443 ==='
curl -sS -o /dev/null -w 'prod80=%{http_code}\n' http://127.0.0.1/
docker ps --filter name=flask_registro_app --format '{{.Names}} {{.Status}}'
docker ps --filter name=nginx_registro_proxy --format '{{.Names}} {{.Status}} {{.Ports}}'
ss -tlnp | egrep ':80 |:443 |:8080' || true
echo SMOKE_OK
