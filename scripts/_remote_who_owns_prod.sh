#!/bin/bash
set -eu
echo '=== who owns ports ==='
docker ps --format '{{.Names}} | {{.Ports}}'
echo '=== content fingerprints ==='
echo -n '80 title/snippet: '
curl -sS http://127.0.0.1/ -L | tr '\n' ' ' | sed 's/<[^>]*>/ /g' | tr -s ' ' | cut -c1-200; echo
echo -n '443 title/snippet: '
curl -sk https://127.0.0.1/ -L | tr '\n' ' ' | sed 's/<[^>]*>/ /g' | tr -s ' ' | cut -c1-200; echo
echo -n '8080 title/snippet: '
curl -sS http://127.0.0.1:8080/ -L | tr '\n' ' ' | sed 's/<[^>]*>/ /g' | tr -s ' ' | cut -c1-200; echo
echo '=== nginx conf live bind ==='
docker inspect nginx_registro_proxy --format '{{range .Mounts}}{{.Source}} -> {{.Destination}}{{println}}{{end}}'
head -80 /opt/sistema-registro-eventos/nginx/default.conf
echo '=== LAST_CUTOVER / LAST_MEDIA ==='
cat /root/backups/registro/LAST_CUTOVER.txt 2>/dev/null || true
cat /root/backups/registro/LAST_MEDIA_RESCUE.txt 2>/dev/null || true
echo '=== prod-live compose ports ==='
grep -n 'ports:\|80:\|443:\|8080' /opt/registro-eventos-app/docker-compose.prod-live.yml 2>/dev/null | head -40 || true
echo '=== flask via proxy health ==='
curl -sS -o /dev/null -w '80=%{http_code}\n' http://127.0.0.1/
curl -sS -o /dev/null -w '8080=%{http_code}\n' http://127.0.0.1:8080/
curl -sS -o /dev/null -w '8080health=%{http_code}\n' http://127.0.0.1:8080/health
# Detect Nest vs Flask markers
echo -n '80_is_next='; curl -sS -L http://127.0.0.1/ | grep -c 'Registro profesional de visitantes\|__NEXT_DATA__\|/_next/static' || true
echo -n '80_is_flask='; curl -sS -L http://127.0.0.1/ | grep -c 'alumnos.html\|empresarios.html\|Flask\|eventoelisa' || true
echo -n '8080_is_next='; curl -sS http://127.0.0.1:8080/ | grep -c 'Registro profesional de visitantes\|/_next/static' || true
echo DONE
