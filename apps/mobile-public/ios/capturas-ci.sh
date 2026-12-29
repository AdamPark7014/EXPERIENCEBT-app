#!/usr/bin/env bash
# Capturas de la app en el simulador, con datos de muestra (`-demo`). Uso: capturas-ci.sh <ruta de ExperienceBT.app> [iphone|ipad]
#   (sin prefijo)  la app ExperienceBT: su inicio, buscar, boletos y cuenta por puesto
#   cliente-…      la app de un solo cliente (marca blanca) desde la misma build: `-cliente feria|demo`
#   se-…           iPhone SE; letra13-/letra20-  letra grande
set -euo pipefail
APP=$1
EQUIPO=${2:-iphone}
ID_APP=mx.experiencebt.boletos
RT=$(xcrun simctl list runtimes -j | python3 -c "import json,sys;r=[x for x in json.load(sys.stdin)['runtimes'] if x['platform']=='iOS' and x['isAvailable']];print(r[-1]['identifier'])")
mkdir -p capturas
PUESTOS="customer artist scanner taquilla venue_manager promoter admin super_admin"
# Las cuentas del equipo abren sus módulos (API de prueba en el puerto 4000).
TRABAJOS="scanner taquilla venue_manager promoter admin super_admin"
export SIMCTL_CHILD_EBT_API_BASE_URL=http://127.0.0.1:4000/api/v1/

encender() {
  UDID=$(xcrun simctl create "cap-$1" "com.apple.CoreSimulator.SimDeviceType.$1" "$RT")
  xcrun simctl boot "$UDID"
  xcrun simctl bootstatus "$UDID" -b
  xcrun simctl status_bar "$UDID" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3
  xcrun simctl install "$UDID" "$APP"
  # Sin esto el permiso de la cámara que pide Acceso se queda encima de las demás capturas.
  xcrun simctl privacy "$UDID" grant camera mx.experiencebt.boletos
}

tomar() {
  local nombre=$1; shift
  xcrun simctl terminate "$UDID" "$ID_APP" 2>/dev/null || true
  xcrun simctl launch "$UDID" "$ID_APP" -demo "$@" > /dev/null
  sleep "${ESPERA:-6}"
  xcrun simctl io "$UDID" screenshot "capturas/$pre$nombre.png" 2> /dev/null
}

principales() {
  tomar inicio
  tomar inicio-comprador -pantalla inicio-comprador
  tomar inicio-visitante -vacio YES
  tomar guardados -pantalla guardados
  tomar inicio-equipo -pantalla inicio-equipo
  tomar buscar -pestana buscar
  tomar buscar-texto -pestana buscar -busca rock
  tomar cartera -pestana cartera
  tomar cartera-vacia -pestana cartera -vacio YES
  tomar cuenta -pestana cuenta
  tomar cuenta-comprador -pantalla cuenta-customer
  tomar cuenta-organizador -pantalla cuenta-promoter
  tomar evento -pantalla evento
}

# --- iPad: menú lateral, cuadrícula y dos columnas, en horizontal y en vertical ---
tableta() {
  local ap=$1 suf=""; [ "$ap" = oscuro ] && suf="-oscuro"
  tomar "inicio$suf" -apariencia "$ap" $GIRO
  tomar "inicio-comprador$suf" -pantalla inicio-comprador -apariencia "$ap" $GIRO
  tomar "inicio-equipo$suf" -pantalla inicio-equipo -apariencia "$ap" $GIRO
  tomar "buscar$suf" -pestana buscar -apariencia "$ap" $GIRO
  tomar "cartera$suf" -pestana cartera -apariencia "$ap" $GIRO
  tomar "cuenta$suf" -pestana cuenta -apariencia "$ap" $GIRO
  tomar "boleto$suf" -boleto YES -apariencia "$ap" $GIRO
  for P in evento evento-feria cuenta-customer cuenta-admin cuenta-super_admin entrar detalle-compra orden-cancelada tu-dia comprar; do
    tomar "$P$suf" -pantalla "$P" -apariencia "$ap" $GIRO
  done
  for P in $TRABAJOS; do tomar "trabajo-$P$suf" -pantalla "trabajo-$P" -apariencia "$ap" $GIRO; done
  ESPERA=40
  for P in comprar-mapa comprar-zona comprar-lugares comprar-pagar; do
    tomar "$P$suf" -cliente demo -inicio cartelera -evento gala-de-primavera -pantalla "$P" -apariencia "$ap" $GIRO
  done
  ESPERA=6
}
if [ "$EQUIPO" = ipad ]; then
  encender "$(xcrun simctl list devicetypes -j | python3 -c "import json,sys;print([d['identifier'].split('.')[-1] for d in json.load(sys.stdin)['devicetypes'] if 'iPad-Air-11' in d['identifier']][-1])")"
  GIRO=""; pre="ipad-v-"; tableta claro
  # El simulador guarda la captura acostada: se endereza.
  # Acostada: una prueba de interfaz gira el simulador y lo sostiene mientras se toman (CapturasUITests/Girar.swift).
  TEST_RUNNER_CAPTURAS_DIR="$PWD/capturas" xcodebuild test -project BoletosApp.xcodeproj -scheme Capturas \
    -destination "id=$UDID" -configuration Debug -derivedDataPath build/dd \
    CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" DEVELOPMENT_TEAM="" > girar.log 2>&1 &
  GIRAR=$!
  for _ in $(seq 180); do [ -f capturas/.girado ] && break; kill -0 "$GIRAR" 2>/dev/null || break; sleep 3; done
  [ -f capturas/.girado ] || { tail -40 girar.log; exit 1; }
  GIRO=""; pre="ipad-h-"; tableta claro; tableta oscuro
  touch capturas/.listo; wait "$GIRAR" || tail -20 girar.log
  rm -f capturas/.girado capturas/.listo
  sips -r 270 capturas/ipad-h-*.png > /dev/null
  exit 0
fi

# --- iPhone 16 Pro ---
pre=""
encender iPhone-16-Pro
principales
for P in $PUESTOS; do tomar "puesto-$P" -pantalla "cuenta-$P"; done
for P in $TRABAJOS; do tomar "trabajo-$P" -pantalla "trabajo-$P"; done
for P in entrar cuenta-correo cuenta-codigo recuperar detalle-compra orden-cancelada orden-movida evento-feria tu-dia aviso-activo comprar; do tomar "$P" -pantalla "$P"; done
tomar boleto -boleto YES
tomar widget -pantalla widget
tomar inicio-oscuro -apariencia oscuro
tomar inicio-comprador-oscuro -pantalla inicio-comprador -apariencia oscuro
tomar buscar-oscuro -pestana buscar -apariencia oscuro
tomar cartera-oscuro -pestana cartera -apariencia oscuro
tomar cuenta-oscuro -pestana cuenta -apariencia oscuro
tomar evento-oscuro -pantalla evento -apariencia oscuro
for P in taquilla super_admin; do tomar "trabajo-$P-oscuro" -pantalla "trabajo-$P" -apariencia oscuro; done
for P in customer taquilla promoter super_admin; do tomar "puesto-$P-oscuro" -pantalla "cuenta-$P" -apariencia oscuro; done

pre="cliente-"
tomar feria-inicio -cliente feria
tomar feria-comprar -cliente feria -pestana comprar
tomar feria-info -cliente feria -pestana info
tomar feria-boleto -cliente feria -boleto YES
tomar feria-fila -cliente feria -pantalla fila-espera
tomar inicio -cliente demo
tomar info -cliente demo -pestana info
tomar cuenta-sesion -cliente demo -pantalla cuenta-sesion
tomar cartelera -cliente demo -inicio cartelera
tomar evento -cliente demo -inicio cartelera -evento noche-de-jazz-2027
tomar comprar-evento -cliente demo -inicio cartelera -evento noche-de-jazz-2027 -pantalla comprar-evento
# El simulador dibuja el recinto 3D sin tarjeta de video: necesita más tiempo que las pantallas nativas.
ESPERA=40
for P in comprar-mapa comprar-zona comprar-lugares comprar-pagar; do
  tomar "$P" -cliente demo -inicio cartelera -evento gala-de-primavera -pantalla "$P"
done
ESPERA=6
xcrun simctl spawn "$UDID" log show --last 6m --style compact --predicate 'eventMessage CONTAINS "recinto3d"' > capturas/recinto3d.txt || true

for T in extra-extra-large:letra13 accessibility-extra-large:letra20; do
  xcrun simctl ui "$UDID" content_size "${T%%:*}"
  pre="${T##*:}-"
  principales
done
xcrun simctl shutdown "$UDID"

# --- iPhone SE: nada debe amontonarse en el chico ---
pre="se-"
encender iPhone-SE-3rd-generation
principales
for P in entrar cuenta-correo comprar boleto; do
  if [ "$P" = boleto ]; then tomar boleto -boleto YES; else tomar "$P" -pantalla "$P"; fi
done
xcrun simctl shutdown "$UDID"
