#!/usr/bin/env bash
# Corre EN EL SERVIDOR (lo sube y lo lanza cargar-llaves-push.ps1). Pone las llaves de push en el .env de
# ExperienceBT y recrea solo ebt-api con la misma imagen. No imprime ninguna llave.
set -euo pipefail

NUEVO=/tmp/push.env.nuevo
ENVF=/opt/experiencebt/.env
[ -f "$NUEVO" ] || { echo "Falta $NUEVO"; exit 1; }
cp -p "$ENVF" "$ENVF.bak-push-$(date +%Y%m%d%H%M%S)"
nombres=$(cut -d= -f1 "$NUEVO" | paste -sd'|')
{ grep -Ev "^(${nombres})=" "$ENVF" || true; cat "$NUEVO"; } > "$ENVF.nuevo"
chmod --reference="$ENVF" "$ENVF.nuevo"
mv "$ENVF.nuevo" "$ENVF"
shred -u "$NUEVO" 2>/dev/null || rm -f "$NUEVO"
echo "Actualizado $ENVF: ${nombres//|/, }"
grep -q '^APP_APPLE_TEAM_ID=.\+' "$ENVF" || grep -q '^APNS_TEAM_ID=.\+' "$ENVF" || echo "AVISO: falta APNS_TEAM_ID (o APP_APPLE_TEAM_ID) en $ENVF para iPhone."

c=ebt-api
files=$(docker inspect "$c" --format '{{index .Config.Labels "com.docker.compose.project.config_files"}}')
dir=$(docker inspect "$c" --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}')
proj=$(docker inspect "$c" --format '{{index .Config.Labels "com.docker.compose.project"}}')
svc=$(docker inspect "$c" --format '{{index .Config.Labels "com.docker.compose.service"}}')
args=()
IFS=',' read -r -a lista <<< "$files"
for f in "${lista[@]}"; do args+=(-f "$f"); done
(cd "$dir" && docker compose -p "$proj" "${args[@]}" up -d --no-deps --no-build "$svc" >/dev/null 2>&1) \
  && echo "Reiniciado $c" || echo "AVISO: no se pudo recrear $c"
rm -f /tmp/push-servidor.sh
echo "Listo."
