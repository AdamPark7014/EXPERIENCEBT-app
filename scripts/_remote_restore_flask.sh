#!/bin/bash
set -eu
echo '=== docker ps -a ==='
docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
echo '=== inspect flask ==='
docker inspect flask_registro_app --format 'Status={{.State.Status}} Exit={{.State.ExitCode}} OOM={{.State.OOMKilled}} Error={{.State.Error}} FinishedAt={{.State.FinishedAt}} StartedAt={{.State.StartedAt}}' || true
docker inspect flask_registro_app --format 'Mounts={{json .Mounts}}' || true
echo '=== nginx / ports ==='
ss -tlnp | egrep ':80 |:443 |:8080' || true
curl -sS -o /dev/null -w 'prod80=%{http_code}\n' http://127.0.0.1/ || true
curl -sS -o /dev/null -w 'prod443=%{http_code}\n' -k https://127.0.0.1/ || true
curl -sS -o /dev/null -w 'staging=%{http_code}\n' http://127.0.0.1:8080/ || true
echo '=== df / free mem ==='
df -h / | tail -1
free -h | head -2
echo '=== recent docker events ==='
docker events --since 30m --until 0s --filter container=flask_registro_app 2>/dev/null | tail -20 || true
# Try start ONLY the flask container (no compose down, no -v)
echo '=== start flask_registro_app (no recreate) ==='
docker start flask_registro_app
sleep 3
docker ps --filter name=flask_registro_app --format '{{.Names}} {{.Status}}'
docker exec flask_registro_app sh -c 'echo ELISA=$(find /app/gafetes_elisa_guardados -type f -name "*.pdf" | wc -l); echo GUARD=$(find /app/gafetes_guardados -type f -name "*.pdf" | wc -l)'
curl -sS -o /dev/null -w 'prod80_after=%{http_code}\n' http://127.0.0.1/ || true
echo FLASK_RESTORE_DONE
