#!/usr/bin/env bash
# Corre EN EL SERVIDOR (lo sube y lo lanza cargar-llaves-centumpay.ps1).
# Deja la cuenta CentumPay como secreto del servidor y la reparte a los servicios.
# No imprime ninguna llave.
set -euo pipefail

SECRETO=/opt/secrets/centumpay.env
install -d -m 700 /opt/secrets
if [ -f /tmp/centumpay.env.nuevo ]; then
  # Las 4 llaves vienen nuevas; los ajustes del servidor (WEBSITE, WL_NAME, TEST_MODE) se conservan.
  if [ -f "$SECRETO" ]; then
    grep -E '^CENTUMPAY_(WEBSITE|WL_NAME|TEST_MODE)=' "$SECRETO" | while IFS= read -r l; do
      grep -q "^${l%%=*}=" /tmp/centumpay.env.nuevo || echo "$l" >> /tmp/centumpay.env.nuevo
    done || true
  fi
  mv /tmp/centumpay.env.nuevo "$SECRETO"
fi
chmod 600 "$SECRETO"
echo "Secreto en $SECRETO ($(grep -c '^CENTUMPAY_' "$SECRETO") variables)."

# Cada sistema recibe las variables por su .env (los compose ya lo cargan).
for envf in /opt/experiencebt/.env /opt/blackticket/.env /opt/blackticket-prueba/.env; do
  [ -f "$envf" ] || continue
  cp -p "$envf" "$envf.bak-centumpay-$(date +%Y%m%d%H%M%S)"
  # CENTUMPAY_LIVE es por sistema (cada uno enciende su cobro real): se conserva
  # el de cada .env y nunca se toma del secreto común.
  { grep -v '^CENTUMPAY_' "$envf" || true; grep -v '^CENTUMPAY_LIVE=' "$SECRETO" || true; grep '^CENTUMPAY_LIVE=' "$envf" || true; } > "$envf.nuevo"
  chmod --reference="$envf" "$envf.nuevo"
  mv "$envf.nuevo" "$envf"
  echo "Actualizado $envf"
done

# Recrea solo los contenedores que usan la pasarela, con la MISMA imagen.
# ebt-worker no usa CentumPay (el aviso lo atiende ebt-api); se deja como está.
for c in ebt-api bt-api bt-prueba-api; do
  docker inspect "$c" >/dev/null 2>&1 || continue
  files=$(docker inspect "$c" --format '{{index .Config.Labels "com.docker.compose.project.config_files"}}')
  dir=$(docker inspect "$c" --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}')
  proj=$(docker inspect "$c" --format '{{index .Config.Labels "com.docker.compose.project"}}')
  svc=$(docker inspect "$c" --format '{{index .Config.Labels "com.docker.compose.service"}}')
  args=()
  IFS=',' read -r -a lista <<< "$files"
  for f in "${lista[@]}"; do args+=(-f "$f"); done
  (cd "$dir" && docker compose -p "$proj" "${args[@]}" up -d --no-deps --no-build "$svc" >/dev/null 2>&1) \
    && echo "Reiniciado $c" || echo "AVISO: no se pudo recrear $c"
done
rm -f /tmp/centumpay-servidor.sh
echo "Listo."
