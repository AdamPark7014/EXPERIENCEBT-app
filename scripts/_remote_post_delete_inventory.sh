#!/bin/bash
set -eu
echo '=== /opt/sistema-registro-eventos ==='
ls -la /opt/sistema-registro-eventos/
echo '=== /opt/registro-eventos-app top (non-apps) ==='
ls -la /opt/registro-eventos-app/ | head -40
echo '=== regenerable existence ==='
for d in frontend css qrs_para_imprimir temp_print backend nginx gafetes_guardados gafetes_elisa_guardados; do
  echo -n "SRE/$d: "; if [ -e /opt/sistema-registro-eventos/$d ]; then echo EXISTS $(du -sh /opt/sistema-registro-eventos/$d 2>/dev/null | awk '{print $1}'); else echo GONE; fi
  echo -n "REA/$d: "; if [ -e /opt/registro-eventos-app/$d ]; then echo EXISTS $(du -sh /opt/registro-eventos-app/$d 2>/dev/null | awk '{print $1}'); else echo GONE; fi
done
echo '=== backups ==='
ls -la /root/backups/registro/
echo '=== any regenerable tarballs ==='
ls -la /root/backups/registro/*regenerable* 2>/dev/null || echo no_regenerable_tar
ls -la /root/backups/registro/*.tar.gz 2>/dev/null || true
# If qrs/temp were never archived, salvage from flask container now (copy-only)
echo '=== salvage regenerable from flask container if needed ==='
SAL=/root/backups/registro/regenerable_from_flask_$(date -u +%Y%m%dT%H%M%SZ)
mkdir -p "$SAL/qrs_para_imprimir" "$SAL/temp_print" "$SAL/frontend" "$SAL/css"
docker cp flask_registro_app:/app/qrs_para_imprimir/. "$SAL/qrs_para_imprimir/" 2>/dev/null || true
docker cp flask_registro_app:/app/temp_print/. "$SAL/temp_print/" 2>/dev/null || true
docker cp flask_registro_app:/app/frontend/. "$SAL/frontend/" 2>/dev/null || true
docker cp flask_registro_app:/app/css/. "$SAL/css/" 2>/dev/null || true
echo SAL=$SAL
find "$SAL" -type f | wc -l
du -sh "$SAL"/* 2>/dev/null || true
tar -czf "${SAL}.tar.gz" -C "$SAL" .
sha256sum "${SAL}.tar.gz" | tee "${SAL}.sha256"
ls -la "${SAL}.tar.gz"
echo '=== final stack ==='
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
curl -sS -o /dev/null -w 'flask80=%{http_code} flask443=%{http_code} staging=%{http_code}\n' http://127.0.0.1/ https://127.0.0.1/ http://127.0.0.1:8080/ 2>/dev/null || {
  curl -sS -o /dev/null -w 'flask80=%{http_code}\n' http://127.0.0.1/
  curl -sS -o /dev/null -w 'flask443=%{http_code}\n' -k https://127.0.0.1/
  curl -sS -o /dev/null -w 'staging=%{http_code}\n' http://127.0.0.1:8080/
}
docker exec flask_registro_app sh -c 'echo ELISA=$(find /app/gafetes_elisa_guardados -type f -name "*.pdf" | wc -l)'
test -f /opt/sistema-registro-eventos/backend/.env && echo BACKEND_ENV_OK || echo BACKEND_ENV_MISSING
test -f /opt/registro-eventos-app/apps/api/assets/badges/gala-de-estrellas.png && echo BRAND_OK
echo INVENTORY_DONE
