#!/bin/bash
set -eu
echo '=== remote build status ==='
ps aux | grep -E 'docker|buildkit|npm' | grep -v grep | head -30 || true
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
ls -la /opt/registro-eventos-app/apps/api/assets/badges/ 2>/dev/null || echo NO_ASSETS
ls -la /opt/registro-eventos-app/apps/web/public/brand/ 2>/dev/null || true
test -f /opt/registro-eventos-app/.env.staging && echo ENV_OK
# Check if images were updated recently
docker images --format '{{.Repository}}:{{.Tag}} {{.ID}} {{.CreatedSince}}' | head -20
echo DONE_STATUS
