#!/bin/sh
# Respaldo diario de la base de datos de ExperienceBT. Corre EN EL SERVIDOR, con cron.
#
# Saca una copia completa (pg_dump, formato propio de Postgres) del contenedor `ebt-db`, comprueba que se puede
# leer y guarda las últimas copias. No detiene nada ni cambia la base: solo lee.
#
# Instalar (una vez, como root en el servidor):
#   install -m 755 respaldo-diario.sh /opt/experiencebt/respaldo-diario.sh
#   ( crontab -l 2>/dev/null | grep -v respaldo-diario; \
#     echo '17 9 * * * /opt/experiencebt/respaldo-diario.sh >> /var/log/ebt-respaldo.log 2>&1' ) | crontab -
# 09:17 UTC son las 03:17 de Puebla; a las 09:30 corren respaldo-nexara y limpiar-cache-build, no encimarlos. Quitar: borrar esa línea con `crontab -e`.
#
# Recuperar una copia (pide confirmación de Adam; borra lo que haya en la base):
#   docker exec -i ebt-db pg_restore -U experiencebt -d experiencebt --clean --if-exists < ARCHIVO.dump
#
# La copia queda en el mismo servidor: sirve contra un borrado o una migración mala, no contra perder el servidor.
# Para eso hay que bajarla a otro lado (por ejemplo con scp a la PC, a `C:\dev\datos\respaldos-experiencebt`).
set -eu

DESTINO="${EBT_RESPALDOS:-/opt/experiencebt/respaldos}"
CONTENEDOR="${EBT_DB_CONTAINER:-ebt-db}"
USUARIO="${EBT_DB_USER:-experiencebt}"
BASE="${EBT_DB_NAME:-experiencebt}"
GUARDAR="${EBT_RESPALDOS_GUARDAR:-7}"
# Con menos de esto libre no se escribe nada: el servidor es compartido y Nexara falla por debajo de unos 8.4 GB. Cada copia pesa unos 7 MB.
MINIMO_LIBRE_MB="${EBT_RESPALDOS_MINIMO_MB:-8600}"

ahora() { date -u +%Y-%m-%dT%H:%M:%SZ; }
mkdir -p "$DESTINO"
chmod 700 "$DESTINO"

libre=$(df -Pm "$DESTINO" | awk 'NR==2 {print $4}')
if [ "$libre" -lt "$MINIMO_LIBRE_MB" ]; then
  echo "$(ahora) SIN RESPALDO: quedan ${libre} MB libres y el mínimo es ${MINIMO_LIBRE_MB} MB"
  exit 1
fi

archivo="$DESTINO/experiencebt-$(date -u +%Y%m%d-%H%M).dump"
parcial="$archivo.parcial"
trap 'rm -f "$parcial"' EXIT

docker exec "$CONTENEDOR" pg_dump -U "$USUARIO" -d "$BASE" -Fc > "$parcial"

# Una copia que no se puede leer no es una copia: se lista su contenido antes de darla por buena.
tablas=$(docker exec -i "$CONTENEDOR" pg_restore -l < "$parcial" | grep -c ' TABLE DATA ' || true)
if [ "$tablas" -lt 10 ]; then
  echo "$(ahora) RESPALDO MALO: solo se leen $tablas tablas en $parcial"
  exit 1
fi

chmod 600 "$parcial"
mv "$parcial" "$archivo"
trap - EXIT

# Se quedan las últimas $GUARDAR; las demás se borran.
ls -1t "$DESTINO"/experiencebt-*.dump 2>/dev/null | tail -n +"$((GUARDAR + 1))" | while read -r viejo; do
  rm -f "$viejo"
done

echo "$(ahora) respaldo listo: $archivo ($(du -h "$archivo" | cut -f1), $tablas tablas, quedan $(ls -1 "$DESTINO"/experiencebt-*.dump | wc -l) copias)"
