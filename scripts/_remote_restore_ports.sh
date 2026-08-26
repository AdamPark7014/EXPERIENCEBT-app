#!/bin/bash
# EMERGENCY: restore Flask nginx on 80/443; staging back to 8080 only.
# Never compose down -v. Never delete volumes.
set -eu
echo '=== BEFORE ==='
docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
grep -n '8080\|8443\|80:80\|443:443' /opt/registro-eventos-app/docker-compose.staging.yml | head -40 || true
ls -la /opt/registro-eventos-app/.env.staging
# Show published ports config
docker inspect registro_staging_nginx --format '{{json .HostConfig.PortBindings}}' || true
docker inspect nginx_registro_proxy --format 'Status={{.State.Status}} Ports={{json .HostConfig.PortBindings}}' || true

echo '=== Stop staging nginx (release 80/443 if held) ==='
docker stop registro_staging_nginx || true

echo '=== Start Flask nginx proxy (existing container, no recreate) ==='
docker start nginx_registro_proxy
sleep 2
docker ps --filter name=nginx_registro_proxy --format '{{.Names}} {{.Status}} {{.Ports}}'

echo '=== Ensure flask app up ==='
docker start flask_registro_app || true
docker start postgres_registro_db || true
sleep 2

echo '=== Fix staging compose ports if mutated ==='
# Backup current staging compose
cp -a /opt/registro-eventos-app/docker-compose.staging.yml /tmp/docker-compose.staging.yml.bak.$(date -u +%Y%m%dT%H%M%SZ)
# Show nginx service ports section
python3 - <<'PY'
from pathlib import Path
p=Path('/opt/registro-eventos-app/docker-compose.staging.yml')
text=p.read_text()
print('--- staging compose excerpt ---')
for i,line in enumerate(text.splitlines(),1):
    if '8080' in line or '8443' in line or '80:80' in line or '443:443' in line or 'nginx' in line.lower() or 'ports:' in line:
        print(f'{i}:{line}')
PY

echo '=== Recreate ONLY staging nginx with staging compose (no -v) ==='
cd /opt/registro-eventos-app
# up nginx only — should bind 8080/8443 per staging file
docker compose -f docker-compose.staging.yml --env-file .env.staging up -d --no-deps nginx
sleep 3

echo '=== AFTER ==='
docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
ss -tlnp | egrep ':80 |:443 |:8080 |:8443' || true
curl -sS -o /dev/null -w 'flask80=%{http_code}\n' http://127.0.0.1/ || true
curl -sS -o /dev/null -w 'flask443=%{http_code}\n' -k https://127.0.0.1/ || true
curl -sS -o /dev/null -w 'staging8080=%{http_code}\n' http://127.0.0.1:8080/ || true
curl -sS http://127.0.0.1:8080/health 2>/dev/null | head -c 200; echo
docker exec flask_registro_app sh -c 'echo ELISA=$(find /app/gafetes_elisa_guardados -type f -name "*.pdf" | wc -l)'
# Who owns 80?
docker ps --format '{{.Names}} {{.Ports}}' | grep -E '0.0.0.0:80->|0.0.0.0:443->' || true
echo RESTORE_PORTS_DONE
